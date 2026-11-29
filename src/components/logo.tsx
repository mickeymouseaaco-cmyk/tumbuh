import { Image, View } from 'react-native';

/** Tumbuh's logo: a tooth and a leaf growing from a DNA strand, rising out of the gum. */
export function LogoMark({ size = 36 }: { size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size * 0.24, borderCurve: 'continuous', overflow: 'hidden' }}>
      <Image source={require('../../assets/images/logo-mark.png')} style={{ width: size, height: size }} accessibilityLabel="Tumbuh" />
    </View>
  );
}
