// Overall dimensions from Sony specifications. Small detail coordinates are
// photograph-based reconstructions. See docs/model-sources.md.
const MODELS = {
  '1000': { id: '1000', width: 17.0, height: 7.4, depth: 2.3,
    lcd: { width: 9.512, height: 5.39, y: .232, z: .9284 },
    analog: [-6.448, -1.94, 1.085], rearZ: -1.094,
    shellScaleX: 170 / 169.4, shellScaleY: 74 / 71.4, backExtension: .22,
    legacyKeys: true, microphone: false, infrared: true, speakerY: -2.70,
    rearRingInner: 1.90, rearRingOuter: 2.61, rearMatte: true },
  '2000': { id: '2000', width: 16.94, height: 7.14, depth: 1.86,
    lcd: { width: 9.512, height: 5.39, y: .225, z: .9284 },
    analog: [-6.512, -1.842, 1.096], rearZ: -.93,
    shellScaleX: 1, shellScaleY: 1, backExtension: 0,
    legacyKeys: true, microphone: false, infrared: false, speakerY: 2.10,
    rearRingInner: 1.90, rearRingOuter: 2.61, rearMatte: false },
  '3000': { id: '3000', width: 16.94, height: 7.14, depth: 1.86,
    lcd: { width: 9.512, height: 5.39, y: .202, z: .9284 },
    analog: [-6.486, -1.799, 1.09], rearZ: -.93,
    shellScaleX: 1, shellScaleY: 1, backExtension: 0,
    legacyKeys: false, microphone: true, infrared: false, speakerY: 2.10,
    rearRingInner: 2.460, rearRingOuter: 2.600, rearMatte: false },
  go: { id: 'go', width: 12.8, height: 6.9, depth: 1.65, slideTravel: 3.5,
    lcd: { width: 8.4, height: 4.76, y: .28, z: .826 },
    analog: [-1.107, -2.125, .16], stickTravel: .20,
    microphone: true, rearMatte: false },
};

export function getModel(id = '3000') { return MODELS[id] || MODELS['3000']; }

export const modelName = id => id === 'go' ? 'PSP Go' : 'PSP-' + id;
