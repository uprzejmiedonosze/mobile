const mockLaunchLibrary = jest.fn();
const mockGetAssetInfo = jest.fn();

jest.mock('react-native', () => ({ Platform: { OS: 'ios' }, AppState: { currentState: 'active' } }));
jest.mock('expo-media-library/legacy', () => ({
  requestPermissionsAsync: async () => ({ granted: true }),
  getAssetInfoAsync: (...a: unknown[]) => mockGetAssetInfo(...a),
}));
jest.mock('expo-image-picker', () => ({
  getMediaLibraryPermissionsAsync: async () => ({ granted: true }),
  launchImageLibraryAsync: (...a: unknown[]) => mockLaunchLibrary(...a),
}));

import { pickPhotos } from '../src/lib/gallery';

describe('pickPhotos na iOS', () => {
  beforeEach(() => {
    mockLaunchLibrary.mockReset();
    mockGetAssetInfo.mockReset();
    jest.spyOn(console, 'log').mockImplementation(() => {});
    jest.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => jest.restoreAllMocks());

  it('zdjęcie bez GPS w EXIF (Live Photo po zmianie klatki) dostaje współrzędne z MediaLibrary mimo stringów', async () => {
    mockLaunchLibrary.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///IMG_1202.HEIC', assetId: 'asset-1', fileName: 'IMG_1202.HEIC', exif: {} }],
    });
    // Tak zwraca legacy expo-media-library na iOS (MediaLibraryUtilities.swift: exportLocation).
    mockGetAssetInfo.mockResolvedValue({ location: { latitude: '52.3960722', longitude: '16.9592083' } });

    const [photo] = await pickPhotos(3, 1);

    expect(photo.exif).toMatchObject({ lat: 52.3961, lng: 16.9592, hasGps: true });
  });

  it('brak lokalizacji w MediaLibrary nie wywraca wyboru', async () => {
    mockLaunchLibrary.mockResolvedValue({
      canceled: false,
      assets: [{ uri: 'file:///a.jpg', assetId: 'asset-2', fileName: 'a.jpg', exif: {} }],
    });
    mockGetAssetInfo.mockResolvedValue({});

    const [photo] = await pickPhotos(3, 1);

    expect(photo.exif).toMatchObject({ lat: null, lng: null, hasGps: false });
  });
});
