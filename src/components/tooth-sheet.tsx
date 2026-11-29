/**
 * The tooth bottom sheet: opens when a tooth is tapped on the chart.
 * Shows the tooth (FDI number, where it is, what it's for, when it comes in and falls out), lets the parent
 * mark it as in, and keeps a history of records — each clearly either a parent's observation or a
 * dentist-confirmed finding, with a note and a photo. A parent's observation is never shown as a diagnosis.
 */
import { Camera, Check, ChevronDown, Eye, Plus, Stethoscope, Trash2, X } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Image, Modal, Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import Animated, { FadeIn, FadeOut, LinearTransition, useAnimatedStyle, useReducedMotion, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { DatePicker } from '@/components/fluoride-card';
import { Crown } from '@/components/mouth';
import { Button, PressableScale, T } from '@/components/ui';
import { pickPhoto } from '@/lib/admin';
import { boxFor } from '@/lib/mouth-geometry';
import { toothAges, toothName, type Jaw, type Kind, type Side } from '@/lib/content';
import { fmt, toKey } from '@/lib/fluoride';
import { haptic } from '@/lib/haptics';
import { FINDINGS, KIND_INFO, WHO_COLOR, deletePhoto, fdi, findingOf, toothLook, placeName, savePhoto, sorted, usePhoto, type By, type Entry } from '@/lib/records';
import { useStore } from '@/lib/store';
import { statusOf, range } from '@/lib/teeth';
import { elevation, fonts, motion, radius, tone, typo, useTheme } from '@/theme';

const L = {
  bm: {
    fdi: 'Nombor FDI',
    usuallyIn: 'Biasa tumbuh',
    usuallyOut: 'Biasa tanggal',
    years: 'tahun',
    isIn: 'Gigi ini sudah tumbuh',
    markIn: 'Tandakan sudah tumbuh',
    records: 'Rekod gigi ini',
    none: 'Belum ada rekod. Tambah apa yang anda nampak, atau apa yang doktor gigi beritahu.',
    add: 'Tambah rekod',
    who: 'Siapa yang rekod?',
    parent: 'Saya perhatikan',
    dentist: 'Doktor gigi sahkan',
    parentBadge: 'Pemerhatian ibu bapa',
    dentistBadge: 'Disahkan doktor gigi',
    what: 'Apa yang anda nampak?',
    dentistAsk: 'Doktor gigi sudah periksa?',
    history: 'Sejarah',
    whatD: 'Apa kata doktor gigi?',
    date: 'Tarikh',
    changeDate: 'Tukar tarikh',
    note: 'Nota (pilihan)',
    notePh: 'cth. tompok kecil di tepi gigi',
    photo: 'Tambah foto',
    photoChange: 'Tukar foto',
    photoNote: 'Foto disimpan di telefon ini sahaja.',
    save: 'Simpan rekod',
    cancel: 'Batal',
    saved: 'Rekod disimpan',
    notDiag: 'Ini pemerhatian anda, bukan diagnosis. Hanya doktor gigi boleh mengesahkan gigi reput.',
    del: 'Padam',
    delAgain: 'Tekan lagi',
    photoMissing: 'Foto ada di telefon lain',
    close: 'Tutup',
    usuallyMonths: 'bln',
  },
  en: {
    fdi: 'FDI number',
    usuallyIn: 'Usually comes in',
    usuallyOut: 'Usually falls out',
    years: 'years',
    isIn: 'This tooth is in',
    markIn: 'Mark as in',
    records: 'Records for this tooth',
    none: 'No records yet. Add what you notice, or what the dentist told you.',
    add: 'Add a record',
    who: 'Who is recording?',
    parent: 'I noticed',
    dentist: 'Dentist confirmed',
    parentBadge: 'Parent observation',
    dentistBadge: 'Dentist confirmed',
    what: 'What do you see?',
    dentistAsk: 'Has a dentist checked it?',
    history: 'History',
    whatD: 'What did the dentist say?',
    date: 'Date',
    changeDate: 'Change date',
    note: 'Note (optional)',
    notePh: 'e.g. small spot near the edge',
    photo: 'Add a photo',
    photoChange: 'Change photo',
    photoNote: 'Photos are kept on this phone only.',
    save: 'Save record',
    cancel: 'Cancel',
    saved: 'Record saved',
    notDiag: 'This is what you noticed, not a diagnosis. Only a dentist can confirm tooth decay.',
    del: 'Delete',
    delAgain: 'Tap again',
    photoMissing: 'Photo is on another phone',
    close: 'Close',
    usuallyMonths: 'mo',
  },
};

function EntryPhoto({ id }: { id?: string }) {
  const { c } = useTheme();
  const { lang } = useStore();
  const uri = usePhoto(id);
  if (!id) return null;
  if (uri === undefined) return <View style={{ height: 150, borderRadius: radius.tile, backgroundColor: c.surfaceAlt }} />; // loading skeleton
  if (!uri) return <T style={[typo.caption, { color: c.textSubtle }]}>{L[lang].photoMissing}</T>;
  return <Image source={{ uri }} resizeMode="cover" style={{ width: '100%', height: 170, borderRadius: radius.tile }} accessibilityIgnoresInvertColors />;
}

function Badge({ by }: { by: By }) {
  const { c } = useTheme();
  const { lang } = useStore();
  const s = L[lang];
  const d = by === 'dentist';
  const col = WHO_COLOR[by];
  const t = { bg: `${col}2E`, fg: d ? '#8EDBFB' : '#CBBDFF' };
  const Icon = d ? Stethoscope : Eye;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 4, borderRadius: radius.pill, backgroundColor: t.bg }}>
      <Icon size={12} color={t.fg} strokeWidth={2.4} />
      <T style={{ fontFamily: fonts.semi, fontSize: 12, lineHeight: 15, color: t.fg }}>{d ? s.dentistBadge : s.parentBadge}</T>
    </View>
  );
}

function EntryCard({ e, onDelete }: { e: Entry; onDelete: () => void }) {
  const { c } = useTheme();
  const { lang } = useStore();
  const s = L[lang];
  const f = findingOf(e.finding);
  const t = tone(c, f.tone);
  const [armed, setArmed] = useState(false);
  return (
    <Animated.View entering={FadeIn.duration(motion.base)} exiting={FadeOut.duration(150)} layout={LinearTransition.duration(motion.base)}
      style={{ gap: 10, padding: 14, borderRadius: radius.tile, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <Badge by={e.by} />
        <T style={[typo.caption, { color: c.textMuted, fontVariant: ['tabular-nums'] }]}>{fmt(e.date, lang)}</T>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: t.fg }} />
        <T style={[typo.heading, { flex: 1, fontSize: 17, lineHeight: 22 }]}>{f[lang]}</T>
      </View>
      {e.note ? <T style={[typo.bodySm, { color: c.text }]}>{e.note}</T> : null}
      <EntryPhoto id={e.photo} />
      {e.by === 'parent' && (lang === 'bm' ? f.adviceBm : f.adviceEn) ? (
        <T style={[typo.caption, { color: t.fg }]}>{lang === 'bm' ? f.adviceBm : f.adviceEn}</T>
      ) : null}
      <PressableScale
        accessibilityRole="button"
        onPress={() => {
          if (!armed) return setArmed(true);
          haptic.soft();
          onDelete();
        }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-end', minHeight: 36, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: armed ? c.onRose : 'transparent' }}>
        <Trash2 size={14} color={armed ? c.ink : c.textMuted} />
        <T style={[typo.caption, { color: armed ? c.ink : c.textMuted }]}>{armed ? s.delAgain : s.del}</T>
      </PressableScale>
    </Animated.View>
  );
}

/**
 * What the parent sees, in one tap. Tapping a choice saves it straight away (today, as a parent observation);
 * tapping another one today replaces it, and tapping the chosen one again clears it. A dentist's finding
 * is one tap more, behind "Doktor gigi sudah periksa?".
 */
function QuickFindings({ tooth }: { tooth: string }) {
  const { c } = useTheme();
  const { lang, records, addEntry, removeEntry } = useStore();
  const s = L[lang];
  const [dentist, setDentist] = useState(false);
  const [saved, setSaved] = useState(false);
  const list = sorted(records[tooth]);
  const today = toKey(new Date());
  const current = list[0];

  const pick = (key: string, by: By) => {
    const todays = list.find((e) => e.by === by && e.date === today && !e.photo && !e.note);
    if (todays?.finding === key) {
      // tapped the chosen one again: clear it
      haptic.soft();
      removeEntry(tooth, todays.id);
      return;
    }
    if (todays) removeEntry(tooth, todays.id);
    addEntry(tooth, { id: `e${Date.now().toString(36)}`, date: today, by, finding: key, note: '' });
    haptic.success();
    setSaved(true);
    setTimeout(() => setSaved(false), 1800);
  };
  const chips = (by: By) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {FINDINGS.filter((x) => x.by === by && !x.key.endsWith('-other')).map((x) => {
        const on = current?.finding === x.key;
        const t = tone(c, x.tone);
        return (
          <PressableScale key={x.key} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => pick(x.key, by)}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: on ? t.bg : c.surface, borderWidth: 1.5, borderColor: on ? t.fg : c.border }}>
            {on ? <Check size={15} color={t.fg} strokeWidth={3} /> : null}
            <T style={[typo.label, { color: on ? t.fg : c.text }]}>{x[lang]}</T>
          </PressableScale>
        );
      })}
    </View>
  );
  const f = current ? findingOf(current.finding) : null;
  const advice = f && current?.by === 'parent' ? (lang === 'bm' ? f.adviceBm : f.adviceEn) : null;

  return (
    <View style={{ gap: 12, marginTop: 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
        <T style={typo.heading}>{s.what}</T>
        {saved ? (
          <Animated.View entering={FadeIn.duration(motion.base)} exiting={FadeOut.duration(200)} style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            <Check size={14} color={tone(c, 'success').fg} strokeWidth={3} />
            <T style={[typo.caption, { color: tone(c, 'success').fg }]}>{s.saved}</T>
          </Animated.View>
        ) : null}
      </View>
      {chips('parent')}
      {advice ? (
        <Animated.View entering={FadeIn.duration(motion.base)} style={{ padding: 12, borderRadius: radius.tile, backgroundColor: tone(c, f!.tone).bg }}>
          <T style={[typo.bodySm, { color: tone(c, f!.tone).fg }]}>{advice}</T>
        </Animated.View>
      ) : null}
      <T style={[typo.caption, { color: c.textSubtle }]}>{s.notDiag}</T>

      {/* the dentist's word, one tap further */}
      <PressableScale accessibilityRole="button" accessibilityState={{ expanded: dentist }} onPress={() => { haptic.tap(); setDentist((v) => !v); }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, alignSelf: 'flex-start' }}>
        <Stethoscope size={16} color={WHO_COLOR.dentist} />
        <T style={[typo.label, { color: c.text }]}>{s.dentistAsk}</T>
        <View style={{ transform: [{ rotate: dentist ? '180deg' : '0deg' }] }}>
          <ChevronDown size={16} color={c.textMuted} />
        </View>
      </PressableScale>
      {dentist ? <Animated.View entering={FadeIn.duration(motion.base)}>{chips('dentist')}</Animated.View> : null}
    </View>
  );
}

export function ToothSheet({ tooth, onClose }: { tooth: string | null; onClose: () => void }) {
  const { c } = useTheme();
  const { lang, age, erupted, toggleTooth, records, removeEntry } = useStore();
  const s = L[lang];
  const insets = useSafeAreaInsets();
  const { height: H } = useWindowDimensions();
  const reduce = useReducedMotion();
  const [showHistory, setShowHistory] = useState(false);
  const y = useSharedValue(H);
  const fade = useSharedValue(0);

  useEffect(() => {
    if (!tooth) return;
    setShowHistory(false);
    y.value = H;
    y.value = withTiming(0, { duration: reduce ? 0 : 340, easing: motion.ease });
    fade.value = withTiming(1, { duration: reduce ? 0 : 240 });
  }, [tooth]); // eslint-disable-line react-hooks/exhaustive-deps

  const close = () => {
    fade.value = withTiming(0, { duration: reduce ? 0 : 200 });
    y.value = withTiming(H, { duration: reduce ? 0 : 240, easing: motion.exit });
    setTimeout(onClose, reduce ? 0 : 250);
  };
  const sheetStyle = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  const backStyle = useAnimatedStyle(() => ({ opacity: fade.value }));

  if (!tooth) return null;
  const [jaw, kind, side] = tooth.split('-') as [Jaw, Kind, Side];
  const status = statusOf(jaw, kind, side, age, erupted);
  const isIn = !!erupted[tooth];
  const info = KIND_INFO[kind];
  const list = sorted(records[tooth]);
  const stat = (label: string, value: string) => (
    <View style={{ flex: 1, gap: 2, padding: 12, borderRadius: radius.tile, backgroundColor: c.surface }}>
      <T style={[typo.caption, { color: c.textMuted }]}>{label}</T>
      <T style={[typo.label, { fontVariant: ['tabular-nums'] }]}>{value}</T>
    </View>
  );

  return (
    <Modal visible transparent animationType="none" statusBarTranslucent onRequestClose={close}>
      <Animated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(5,4,14,0.62)' }, backStyle]}>
        <Pressable accessibilityRole="button" accessibilityLabel={s.close} onPress={close} style={{ flex: 1 }} />
      </Animated.View>
      <Animated.View
        style={[
          { position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: H * 0.9, alignItems: 'center' },
          sheetStyle,
        ]}>
        <View style={{ width: '100%', maxWidth: 560, maxHeight: H * 0.9, backgroundColor: c.surfaceRaised, borderTopLeftRadius: 28, borderTopRightRadius: 28, borderWidth: 1, borderColor: c.border, boxShadow: elevation.raised }}>
          {/* grabber + close */}
          <View style={{ alignItems: 'center', paddingTop: 10 }}>
            <View style={{ width: 40, height: 5, borderRadius: 3, backgroundColor: c.borderStrong }} />
          </View>
          <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 12, paddingBottom: insets.bottom + 28, gap: 16 }} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {/* header */}
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              <View style={{ width: 64, height: 64, borderRadius: 20, backgroundColor: c.gum, alignItems: 'center', justifyContent: 'center', overflow: 'hidden', borderWidth: 2, borderColor: c.accentBorder }}>
                <Crown kind={kind} status={status} s={64 / boxFor(kind)} look={toothLook(records[tooth])} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <T style={[typo.heading, { fontSize: 20, lineHeight: 25 }]}>{toothName(jaw, kind, lang)}</T>
                <T style={[typo.caption, { color: c.textMuted }]}>{placeName(jaw, side, lang)}</T>
              </View>
              <View style={{ alignItems: 'center', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 14, backgroundColor: c.brandSoft }}>
                <T style={{ fontFamily: fonts.medium, fontSize: 11, lineHeight: 13, color: c.onBrandSoft }}>FDI</T>
                <T style={{ fontFamily: fonts.display, fontSize: 20, lineHeight: 24, color: c.onBrandSoft, fontVariant: ['tabular-nums'] }}>{fdi(jaw, kind, side)}</T>
              </View>
              <PressableScale accessibilityRole="button" accessibilityLabel={s.close} onPress={close} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface, borderWidth: 1, borderColor: c.border, alignItems: 'center', justifyContent: 'center' }}>
                <X size={20} color={c.text} />
              </PressableScale>
            </View>

            {/* what it is */}
            <T style={[typo.body, { color: c.text }]}>{info[lang]}</T>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {stat(s.usuallyIn, range(toothAges[jaw][kind], s.usuallyMonths))}
              {stat(s.usuallyOut, `${info.out[0]}–${info.out[1]} ${s.years}`)}
            </View>

            {/* in or not */}
            <PressableScale
              accessibilityRole="switch"
              accessibilityState={{ checked: isIn }}
              onPress={() => { isIn ? haptic.soft() : haptic.success(); toggleTooth(tooth); }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56, paddingHorizontal: 16, borderRadius: radius.tile, backgroundColor: isIn ? tone(c, 'success').bg : c.surface, borderWidth: 1, borderColor: isIn ? tone(c, 'success').fg : c.border }}>
              <View style={{ width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', backgroundColor: isIn ? tone(c, 'success').fg : 'transparent', borderWidth: isIn ? 0 : 2, borderColor: c.borderStrong }}>
                {isIn ? <Check size={15} color={c.ink} strokeWidth={3} /> : null}
              </View>
              <T style={[typo.label, { flex: 1, fontSize: 15, color: isIn ? tone(c, 'success').fg : c.text }]}>{isIn ? s.isIn : s.markIn}</T>
            </PressableScale>

            {/* one tap: what the parent sees on this tooth */}
            <QuickFindings tooth={tooth} />

            {list.length ? (
              <PressableScale accessibilityRole="button" accessibilityState={{ expanded: showHistory }} onPress={() => setShowHistory((v) => !v)}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 40, alignSelf: 'flex-start' }}>
                <T style={[typo.label, { color: c.textMuted }]}>{s.history} ({list.length})</T>
                <View style={{ transform: [{ rotate: showHistory ? '180deg' : '0deg' }] }}>
                  <ChevronDown size={16} color={c.textMuted} />
                </View>
              </PressableScale>
            ) : null}
            {showHistory
              ? list.map((e) => (
                  <EntryCard
                    key={e.id}
                    e={e}
                    onDelete={() => {
                      if (e.photo) deletePhoto(e.photo);
                      removeEntry(tooth, e.id);
                    }}
                  />
                ))
              : null}
          </ScrollView>
        </View>
      </Animated.View>
    </Modal>
  );
}
