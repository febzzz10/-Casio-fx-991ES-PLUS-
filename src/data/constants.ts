export interface ScientificConstant {
  code: string; // '01'..'40'
  symbol: string;
  name: string;
  value: string;
  unit: string;
}

/** All 40 official Casio fx-991ES PLUS scientific constants (CODATA). */
export const SCIENTIFIC_CONSTANTS: ScientificConstant[] = [
  { code: '01', symbol: 'mp', name: 'Proton mass', value: '1.672621777e-27', unit: 'kg' },
  { code: '02', symbol: 'mn', name: 'Neutron mass', value: '1.674927351e-27', unit: 'kg' },
  { code: '03', symbol: 'me', name: 'Electron mass', value: '9.10938291e-31', unit: 'kg' },
  { code: '04', symbol: 'mμ', name: 'Muon mass', value: '1.883531475e-28', unit: 'kg' },
  { code: '05', symbol: 'a0', name: 'Bohr radius', value: '5.2917721092e-11', unit: 'm' },
  { code: '06', symbol: 'h', name: 'Planck constant', value: '6.62606957e-34', unit: 'J·s' },
  { code: '07', symbol: 'μN', name: 'Nuclear magneton', value: '5.05078353e-27', unit: 'J/T' },
  { code: '08', symbol: 'μB', name: 'Bohr magneton', value: '9.27400968e-24', unit: 'J/T' },
  { code: '09', symbol: 'ħ', name: 'Reduced Planck constant', value: '1.054571726e-34', unit: 'J·s' },
  { code: '10', symbol: 'α', name: 'Fine-structure constant', value: '7.2973525698e-3', unit: '' },
  { code: '11', symbol: 're', name: 'Classical electron radius', value: '2.8179403267e-15', unit: 'm' },
  { code: '12', symbol: 'λc', name: 'Compton wavelength', value: '2.4263102389e-12', unit: 'm' },
  { code: '13', symbol: 'γp', name: 'Proton gyromagnetic ratio', value: '2.675222005e8', unit: 's⁻¹·T⁻¹' },
  { code: '14', symbol: 'λcp', name: 'Proton Compton wavelength', value: '1.32140985623e-15', unit: 'm' },
  { code: '15', symbol: 'λcn', name: 'Neutron Compton wavelength', value: '1.3195909068e-15', unit: 'm' },
  { code: '16', symbol: 'R∞', name: 'Rydberg constant', value: '1.0973731568539e7', unit: 'm⁻¹' },
  { code: '17', symbol: 'u', name: 'Atomic mass constant', value: '1.660538921e-27', unit: 'kg' },
  { code: '18', symbol: 'μp', name: 'Proton magnetic moment', value: '1.410606743e-26', unit: 'J/T' },
  { code: '19', symbol: 'μe', name: 'Electron magnetic moment', value: '-9.28476430e-24', unit: 'J/T' },
  { code: '20', symbol: 'μn', name: 'Neutron magnetic moment', value: '-9.6623647e-27', unit: 'J/T' },
  { code: '21', symbol: 'μμ', name: 'Muon magnetic moment', value: '-4.49044807e-26', unit: 'J/T' },
  { code: '22', symbol: 'F', name: 'Faraday constant', value: '96485.3365', unit: 'C/mol' },
  { code: '23', symbol: 'e', name: 'Elementary charge', value: '1.602176565e-19', unit: 'C' },
  { code: '24', symbol: 'NA', name: 'Avogadro constant', value: '6.02214129e23', unit: 'mol⁻¹' },
  { code: '25', symbol: 'k', name: 'Boltzmann constant', value: '1.3806488e-23', unit: 'J/K' },
  { code: '26', symbol: 'Vm', name: 'Molar volume of ideal gas', value: '0.022710953', unit: 'm³/mol' },
  { code: '27', symbol: 'R', name: 'Molar gas constant', value: '8.3144621', unit: 'J/(mol·K)' },
  { code: '28', symbol: 'c0', name: 'Speed of light in vacuum', value: '299792458', unit: 'm/s' },
  { code: '29', symbol: 'c1', name: 'First radiation constant', value: '3.74177153e-16', unit: 'W·m²' },
  { code: '30', symbol: 'c2', name: 'Second radiation constant', value: '0.014387770', unit: 'm·K' },
  { code: '31', symbol: 'σ', name: 'Stefan-Boltzmann constant', value: '5.670373e-8', unit: 'W/(m²·K⁴)' },
  { code: '32', symbol: 'ε0', name: 'Electric constant', value: '8.854187817e-12', unit: 'F/m' },
  { code: '33', symbol: 'μ0', name: 'Magnetic constant', value: '1.2566370614359173e-6', unit: 'N/A²' },
  { code: '34', symbol: 'Φ0', name: 'Magnetic flux quantum', value: '2.067833758e-15', unit: 'Wb' },
  { code: '35', symbol: 'g', name: 'Standard acceleration of gravity', value: '9.80665', unit: 'm/s²' },
  { code: '36', symbol: 'G0', name: 'Conductance quantum', value: '7.7480917346e-5', unit: 'S' },
  { code: '37', symbol: 'Z0', name: 'Characteristic impedance of vacuum', value: '376.730313461', unit: 'Ω' },
  { code: '38', symbol: 't', name: 'Celsius temperature', value: '273.15', unit: 'K' },
  { code: '39', symbol: 'G', name: 'Newtonian constant of gravitation', value: '6.67384e-11', unit: 'm³/(kg·s²)' },
  { code: '40', symbol: 'atm', name: 'Standard atmosphere', value: '101325', unit: 'Pa' },
];

export const CONST_BY_CODE: Record<string, ScientificConstant> = Object.fromEntries(
  SCIENTIFIC_CONSTANTS.map((c) => [c.code, c])
);
