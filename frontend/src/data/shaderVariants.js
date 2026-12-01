export const SHADER_VARIANTS = {
  pearl: {
    id: 'pearl',
    label: 'Twilight Pearl',
    subtitle: 'Luminous Indigo Silk & Champagne Caustics',
    bgColor: [0.095, 0.12, 0.225],  // Lighter twilight indigo (#181f39)
    colorA: [0.56, 0.52, 0.98],    // Vivid iridescent lavender
    colorB: [0.38, 0.84, 0.99],    // Luminous sky cyan
    colorC: [0.97, 0.90, 0.76],    // Champagne pearl highlight
    turbulence: 1.45,
    waveScale: 2.1,
    caustic: 0.75,
    prism: 0.55,
    glow: 1.15,
    speed: 1.0,
  },
  aurora: {
    id: 'aurora',
    label: 'Iridescent Silk',
    subtitle: 'Violet Mist & Rose Quartz Ribbons',
    bgColor: [0.115, 0.095, 0.235], // Luminous twilight plum
    colorA: [0.76, 0.48, 0.99],    // Electric lavender
    colorB: [0.98, 0.56, 0.82],    // Rose quartz silk
    colorC: [0.54, 0.88, 1.0],     // Ice aurora crest
    turbulence: 1.85,
    waveScale: 1.75,
    caustic: 0.45,
    prism: 0.8,
    glow: 1.25,
    speed: 1.25,
  },
  caustic: {
    id: 'caustic',
    label: 'Ocean Caustics',
    subtitle: 'Refractive Water & Crystal Waves',
    bgColor: [0.075, 0.135, 0.245], // Luminous oceanic sapphire
    colorA: [0.22, 0.78, 0.98],    // Cerulean water
    colorB: [0.68, 0.94, 1.0],     // Bright aqua refraction
    colorC: [0.72, 0.65, 1.0],     // Moonlit periwinkle
    turbulence: 2.05,
    waveScale: 2.75,
    caustic: 1.35,
    prism: 0.7,
    glow: 1.2,
    speed: 1.15,
  },
  champagne: {
    id: 'champagne',
    label: 'Golden Velvet',
    subtitle: 'Warm Stage Glow & Amber Silk',
    bgColor: [0.135, 0.105, 0.195], // Lighter warm evening velvet
    colorA: [0.97, 0.78, 0.52],    // Warm gold rush
    colorB: [0.92, 0.54, 0.74],    // Dusty rose spotlight
    colorC: [0.74, 0.68, 1.0],     // Stage amethyst
    turbulence: 1.3,
    waveScale: 1.95,
    caustic: 0.65,
    prism: 0.5,
    glow: 1.22,
    speed: 0.95,
  },
};
