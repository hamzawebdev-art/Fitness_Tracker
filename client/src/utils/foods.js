import { useEffect, useState } from 'react';
import api from '../api/client';

// Food list used for auto-fill. Values are approximate, for ONE unit (serving / piece / cup / 100 g ...).
// [name, unit, kcal, protein g, carbs g, fat g, [aliases you can also type]]
const RAW = [
  ['Egg (boiled)', 'pc', 78, 6.3, 0.6, 5.3, ['egg', 'boiled egg', 'anda']],
  ['Egg (fried)', 'pc', 90, 6, 0.4, 7, ['fried egg']],
  ['Omelette (2 eggs)', 'serving', 190, 13, 1, 15, ['omelette', 'omelet']],
  ['Roti / Chapati', 'pc', 100, 3, 18, 2, ['roti', 'chapati', 'chapatti', 'phulka']],
  ['Paratha', 'pc', 260, 5, 34, 12, ['paratha', 'parantha']],
  ['Aloo paratha', 'pc', 300, 6, 40, 13, []],
  ['Naan', 'pc', 260, 8, 45, 5, []],
  ['White rice (cooked)', 'cup', 205, 4.3, 45, 0.4, ['rice', 'chawal', 'white rice']],
  ['Brown rice (cooked)', 'cup', 215, 5, 45, 1.8, ['brown rice']],
  ['Pulao', 'plate', 400, 9, 60, 13, ['pilau']],
  ['Khichdi', 'cup', 220, 8, 40, 3, []],
  ['Chicken breast (grilled)', '100 g', 165, 31, 0, 3.6, ['chicken breast', 'grilled chicken', 'chicken']],
  ['Chicken thigh (cooked)', '100 g', 210, 26, 0, 11, []],
  ['Chicken biryani', 'plate', 480, 24, 58, 15, ['biryani']],
  ['Karahi chicken', 'cup', 300, 25, 8, 19, ['karahi', 'chicken karahi']],
  ['Nihari', 'cup', 400, 26, 8, 29, []],
  ['Halwa puri', 'plate', 650, 12, 80, 30, ['halwa poori']],
  ['Daal (cooked)', 'cup', 230, 18, 40, 1, ['daal', 'dal', 'lentils']],
  ['Chickpeas (cooked)', 'cup', 270, 15, 45, 4, ['chana', 'chickpeas']],
  ['Chana chaat', 'bowl', 220, 9, 34, 5, []],
  ['Vegetable curry', 'cup', 150, 4, 16, 8, ['sabzi', 'veg curry']],
  ['Beef / mutton curry', 'cup', 310, 24, 6, 21, ['beef curry', 'mutton curry', 'curry']],
  ['Mutton (cooked)', '100 g', 290, 25, 0, 21, ['mutton']],
  ['Seekh kebab', 'pc', 130, 10, 3, 9, ['kebab']],
  ['Fish (grilled)', '100 g', 140, 24, 0, 4.5, ['fish']],
  ['Tuna (canned)', '100 g', 130, 28, 0, 1, ['tuna']],
  ['Paneer', '100 g', 265, 18, 1.2, 20, []],
  ['Yogurt (plain)', 'cup', 150, 8.5, 11, 8, ['yogurt', 'yoghurt', 'dahi', 'curd']],
  ['Lassi (sweet)', 'glass', 250, 7, 40, 7, ['lassi']],
  ['Milk', 'cup', 120, 8, 12, 5, ['doodh']],
  ['Cheese slice', 'pc', 70, 4, 0.5, 6, ['cheese']],
  ['Oats (cooked)', 'cup', 160, 6, 28, 3, ['oats', 'oatmeal', 'daliya']],
  ['Cornflakes with milk', 'bowl', 230, 7, 40, 4, ['cornflakes']],
  ['Bread slice', 'pc', 80, 3, 15, 1, ['bread', 'toast']],
  ['Pasta (cooked)', 'cup', 220, 8, 43, 1.3, ['pasta']],
  ['Potato (boiled)', 'pc', 160, 4, 37, 0.2, ['potato', 'aloo']],
  ['Sweet potato', 'pc', 115, 2, 27, 0.1, []],
  ['Salad (mixed)', 'bowl', 60, 2, 10, 1, ['salad']],
  ['Banana', 'pc', 105, 1.3, 27, 0.4, ['kela']],
  ['Apple', 'pc', 95, 0.5, 25, 0.3, ['saib']],
  ['Orange', 'pc', 62, 1.2, 15, 0.2, ['malta']],
  ['Mango', 'cup', 100, 1, 25, 0.6, ['aam']],
  ['Watermelon', 'cup', 46, 0.9, 11.5, 0.2, ['tarbooz']],
  ['Grapes', 'cup', 62, 0.6, 16, 0.3, ['angoor']],
  ['Dates', 'pc', 66, 0.4, 18, 0, ['khajoor', 'date']],
  ['Avocado', 'pc', 240, 3, 13, 22, []],
  ['Almonds', '30 g', 175, 6, 6, 15, ['badam']],
  ['Peanuts', '30 g', 170, 7, 5, 14, ['moongphali']],
  ['Peanut butter', 'tbsp', 95, 4, 3, 8, []],
  ['Protein shake', 'scoop', 120, 24, 3, 1.5, ['whey', 'protein']],
  ['Tea with milk & sugar', 'cup', 60, 1.5, 9, 2, ['chai', 'tea']],
  ['Coffee with milk', 'cup', 60, 3, 6, 3, ['coffee']],
  ['Orange juice', 'glass', 110, 2, 26, 0.5, ['juice']],
  ['Cola / soft drink', 'can', 140, 0, 39, 0, ['cola', 'pepsi', 'coke', 'soft drink']],
  ['Samosa', 'pc', 260, 4, 28, 15, []],
  ['Pakora (5 pcs)', 'serving', 300, 6, 28, 18, ['pakora', 'pakoray']],
  ['Chicken sandwich', 'pc', 350, 22, 36, 12, ['sandwich']],
  ['Burger (chicken)', 'pc', 450, 24, 40, 21, ['burger']],
  ['Pizza slice', 'pc', 285, 12, 36, 10, ['pizza']],
  ['French fries', 'serving', 365, 4, 48, 17, ['fries', 'chips']],
  ['Chicken soup', 'bowl', 100, 8, 8, 3, ['soup']],
  ['Gulab jamun', 'pc', 150, 2, 25, 5, []],
  ['Kheer', 'bowl', 250, 6, 40, 8, []],
  ['Ice cream', 'scoop', 140, 2.5, 16, 7, []],
  ['Chocolate bar', 'pc', 230, 3, 26, 13, ['chocolate']],
  ['Biscuits', 'pc', 50, 0.7, 7, 2.2, ['biscuit', 'cookie']],
  ['Honey', 'tbsp', 64, 0, 17, 0, ['shahad']],
  ['Butter', 'tbsp', 100, 0, 0, 11, ['makhan']],
  ['Cooking oil', 'tbsp', 120, 0, 0, 14, ['oil', 'ghee']],
  ['Sugar', 'tsp', 16, 0, 4, 0, ['cheeni']],
];

// How the foods are grouped in the picker
export const FOOD_CATS = ['Breakfast & bread', 'Rice & meals', 'Meat & protein', 'Dairy', 'Fruits & nuts', 'Drinks', 'Snacks & sweets', 'Basics'];
const CAT_RULES = [
  ['Drinks', /^(tea|coffee|orange juice|cola)/i],
  ['Meat & protein', /(chicken breast|chicken thigh|mutton \(|seekh|fish|tuna|paneer|protein shake)/i],
  ['Dairy', /^(yogurt|lassi|milk|cheese)/i],
  ['Fruits & nuts', /^(banana|apple|orange$|mango|watermelon|grapes|dates|avocado|almonds|peanut)/i],
  ['Basics', /^(honey|butter|cooking oil|sugar)/i],
  ['Snacks & sweets', /(samosa|pakora|sandwich|burger|pizza|fries|gulab|kheer|ice cream|chocolate|biscuits)/i],
  ['Breakfast & bread', /(egg|omelette|roti|paratha|naan|oats|cornflakes|bread|halwa)/i],
];
const catOf = (name) => (CAT_RULES.find(([, re]) => re.test(name)) || ['Rice & meals'])[0];

// Shown in the app so users (and reviewers) know where the numbers come from
export const FOOD_SOURCE = 'Calories and macros are approximate averages for one typical portion, taken from a built-in reference list of common foods (including Pakistani/Indian dishes). Real values vary with recipe and size, so you can edit any number.';

export const FOODS = RAW.map(([name, unit, calories, protein, carbs, fat, alias]) => ({
  name, cat: catOf(name),
  unit,
  calories, protein, carbs, fat, alias,
}));

const norm = (s) => String(s || '').trim().toLowerCase();

// exact match on name or alias (case-insensitive)
export const findFood = (text) => {
  const n = norm(text);
  if (!n) return null;
  return FOODS.find((f) => norm(f.name) === n || f.alias.includes(n)) || null;
};

// The live list comes from the server (managed by the admin in Food Library). The built-in list above is only the fallback.
let cache = null;
export function useFoods() {
  const [foods, setFoods] = useState(cache || FOODS);
  useEffect(() => {
    let alive = true;
    api.get('/foods').then((r) => { if (r.data.items.length || cache) { cache = r.data.items; if (alive) setFoods(cache); } }).catch(() => {});
    return () => { alive = false; };
  }, []);
  return foods;
}
export const findIn = (foods, text) => {
  const n = norm(text);
  if (!n) return null;
  return foods.find((f) => norm(f.name) === n || (f.alias || []).includes(n)) || null;
};
