// Data is always stored in kg / cm. These helpers convert for display and for form input.
import { useAuth } from '../context/AuthContext';

const KG_PER_LB = 0.45359237;
const r1 = (n) => Math.round(n * 10) / 10;

export function useUnits() {
  const { user } = useAuth();
  const w = user?.settings?.units?.weight === 'lb' ? 'lb' : 'kg';
  const l = user?.settings?.units?.length === 'in' ? 'in' : 'cm';
  // stored -> display number
  const fromKg = (v) => (v === null || v === undefined || v === '' ? v : w === 'lb' ? r1(v / KG_PER_LB) : r1(Number(v)));
  const fromCm = (v) => (v === null || v === undefined || v === '' ? v : l === 'in' ? r1(v / 2.54) : r1(Number(v)));
  // display input -> stored (kg / cm)
  const toKg = (v) => (v === '' || v === null || v === undefined ? v : Math.round((w === 'lb' ? Number(v) * KG_PER_LB : Number(v)) * 100) / 100);
  const toCm = (v) => (v === '' || v === null || v === undefined ? v : Math.round((l === 'in' ? Number(v) * 2.54 : Number(v)) * 100) / 100);
  // convert limits for <input min/max> (kg-based -> display)
  const lim = (kg) => Math.round(w === 'lb' ? kg / KG_PER_LB : kg);
  const limL = (cm) => Math.round(l === 'in' ? cm / 2.54 : cm);
  return { w, l, fromKg, fromCm, toKg, toCm, lim, limL };
}
