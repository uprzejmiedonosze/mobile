// Grafiki Bestiariusza (koncepty z Nano Banana, wycięte do 256×256). Klucz: gatunek (`sidewalk`), gatunek+rzadkość
// (`sidewalk-rare`) albo gatunek+wariant (`sidewalk-ancient`); wybór wg artKey() z src/lib/bestiary.ts.
// Brak grafiki (np. `disabled`) = ikona zastępcza w CreatureCard. Nowa grafika = plik tutaj + wpis poniżej.
import type { ImageSourcePropType } from 'react-native';

export const BESTIARY_ART: Record<string, ImageSourcePropType> = {
  sidewalk: require('./sidewalk.jpg'),
  'sidewalk-common': require('./sidewalk-common.jpg'),
  'sidewalk-rare': require('./sidewalk-rare.jpg'),
  'sidewalk-epic': require('./sidewalk-epic.jpg'),
  'sidewalk-legendary': require('./sidewalk-legendary.jpg'),
  'sidewalk-ancient': require('./sidewalk-ancient.jpg'),
  green: require('./green.jpg'),
  'green-legendary': require('./green-legendary.jpg'),
  'green-ancient': require('./green-ancient.jpg'),
  crossing: require('./crossing.jpg'),
  stop: require('./stop.jpg'),
  bike: require('./bike.jpg'),
  intersection: require('./intersection.jpg'),
  sign: require('./sign.jpg'),
  heavy: require('./heavy.jpg'),
  mystery: require('./mystery.jpg'),
};

export const EGG_ART: ImageSourcePropType = require('./egg.jpg');
