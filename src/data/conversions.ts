import Decimal from 'decimal.js';

export interface MetricConversion {
  code: string; // '01'..'40'
  label: string; // e.g. 'in▸cm'
  detail: string;
  apply: (value: Decimal) => Decimal;
}

const mul = (factor: string) => (v: Decimal) => v.times(new Decimal(factor));
const div = (factor: string) => (v: Decimal) => v.div(new Decimal(factor));

/** All 40 official Casio fx-991ES PLUS metric conversions (CONV 01–40). */
export const METRIC_CONVERSIONS: MetricConversion[] = [
  { code: '01', label: 'in▸cm', detail: '× 2.54', apply: mul('2.54') },
  { code: '02', label: 'cm▸in', detail: '÷ 2.54', apply: div('2.54') },
  { code: '03', label: 'ft▸m', detail: '× 0.3048', apply: mul('0.3048') },
  { code: '04', label: 'm▸ft', detail: '÷ 0.3048', apply: div('0.3048') },
  { code: '05', label: 'yd▸m', detail: '× 0.9144', apply: mul('0.9144') },
  { code: '06', label: 'm▸yd', detail: '÷ 0.9144', apply: div('0.9144') },
  { code: '07', label: 'mile▸km', detail: '× 1.609344', apply: mul('1.609344') },
  { code: '08', label: 'km▸mile', detail: '÷ 1.609344', apply: div('1.609344') },
  { code: '09', label: 'n mile▸m', detail: '× 1852', apply: mul('1852') },
  { code: '10', label: 'm▸n mile', detail: '÷ 1852', apply: div('1852') },
  { code: '11', label: 'acre▸m²', detail: '× 4046.8564224', apply: mul('4046.8564224') },
  { code: '12', label: 'm²▸acre', detail: '÷ 4046.8564224', apply: div('4046.8564224') },
  { code: '13', label: 'gal(US)▸L', detail: '× 3.785411784', apply: mul('3.785411784') },
  { code: '14', label: 'L▸gal(US)', detail: '÷ 3.785411784', apply: div('3.785411784') },
  { code: '15', label: 'gal(UK)▸L', detail: '× 4.54609', apply: mul('4.54609') },
  { code: '16', label: 'L▸gal(UK)', detail: '÷ 4.54609', apply: div('4.54609') },
  { code: '17', label: 'pc▸km', detail: '× 3.085677581e13', apply: mul('3.085677581e13') },
  { code: '18', label: 'km▸pc', detail: '÷ 3.085677581e13', apply: div('3.085677581e13') },
  { code: '19', label: 'km/h▸m/s', detail: '÷ 3.6', apply: div('3.6') },
  { code: '20', label: 'm/s▸km/h', detail: '× 3.6', apply: mul('3.6') },
  { code: '21', label: 'oz▸g', detail: '× 28.349523125', apply: mul('28.349523125') },
  { code: '22', label: 'g▸oz', detail: '÷ 28.349523125', apply: div('28.349523125') },
  { code: '23', label: 'lb▸kg', detail: '× 0.45359237', apply: mul('0.45359237') },
  { code: '24', label: 'kg▸lb', detail: '÷ 0.45359237', apply: div('0.45359237') },
  { code: '25', label: 'atm▸Pa', detail: '× 101325', apply: mul('101325') },
  { code: '26', label: 'Pa▸atm', detail: '÷ 101325', apply: div('101325') },
  { code: '27', label: 'mmHg▸Pa', detail: '× 133.3223684', apply: mul('133.3223684') },
  { code: '28', label: 'Pa▸mmHg', detail: '÷ 133.3223684', apply: div('133.3223684') },
  { code: '29', label: 'hp▸kW', detail: '× 0.745699872', apply: mul('0.745699872') },
  { code: '30', label: 'kW▸hp', detail: '÷ 0.745699872', apply: div('0.745699872') },
  { code: '31', label: 'kgf/cm²▸Pa', detail: '× 98066.5', apply: mul('98066.5') },
  { code: '32', label: 'Pa▸kgf/cm²', detail: '÷ 98066.5', apply: div('98066.5') },
  { code: '33', label: 'kgf·m▸J', detail: '× 9.80665', apply: mul('9.80665') },
  { code: '34', label: 'J▸kgf·m', detail: '÷ 9.80665', apply: div('9.80665') },
  { code: '35', label: 'lbf/in²▸kPa', detail: '× 6.894757293', apply: mul('6.894757293') },
  { code: '36', label: 'kPa▸lbf/in²', detail: '÷ 6.894757293', apply: div('6.894757293') },
  { code: '37', label: '°F▸°C', detail: '(x−32)×5/9', apply: (v) => v.minus(32).times(5).div(9) },
  { code: '38', label: '°C▸°F', detail: 'x×9/5+32', apply: (v) => v.times(9).div(5).plus(32) },
  { code: '39', label: 'J▸cal', detail: '÷ 4.184', apply: div('4.184') },
  { code: '40', label: 'cal▸J', detail: '× 4.184', apply: mul('4.184') },
];

export const CONV_BY_CODE: Record<string, MetricConversion> = Object.fromEntries(
  METRIC_CONVERSIONS.map((c) => [c.code, c])
);
