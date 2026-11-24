// Door colours for the price calculator: the cabinet and wardrobe colours named across auxwood.com
// (cabinet models, products, projects and the wardrobe pages), counted on 2026-11-24.
// `wood` colours get a wood grain in the 3D view.
export type Swatch = { id: string; name: string; hex: string; wood?: boolean };
export const PALETTE: Swatch[] = [
  { id: 'white', name: 'سفید', hex: '#f1efea' },
  { id: 'milk', name: 'شیری', hex: '#ece3d1' },
  { id: 'bone', name: 'استخوانی', hex: '#e3d8c1' },
  { id: 'cream', name: 'کرم', hex: '#e0cba3' },
  { id: 'beige', name: 'بژ', hex: '#d2bf9e' },
  { id: 'nescafe', name: 'نسکافه‌ای', hex: '#a6836a' },
  { id: 'oak', name: 'بلوط', hex: '#b68c5d', wood: true },
  { id: 'walnut', name: 'چوب گردو', hex: '#6f4b33', wood: true },
  { id: 'brown', name: 'قهوه‌ای تیره', hex: '#4a3326' },
  { id: 'grey', name: 'طوسی', hex: '#a8aaa9' },
  { id: 'ash', name: 'خاکستری', hex: '#6d7073' },
  { id: 'mint', name: 'سبز نعناعی', hex: '#bed4c5' },
  { id: 'olive', name: 'سبز زیتونی', hex: '#7c7e56' },
  { id: 'jade', name: 'سبز یشمی', hex: '#2f5a4b' },
  { id: 'darkgreen', name: 'سبز تیره', hex: '#2f3b32' },
  { id: 'blue', name: 'آبی', hex: '#7090aa' },
  { id: 'navy', name: 'سرمه‌ای', hex: '#26314b' },
  { id: 'crimson', name: 'زرشکی', hex: '#6b2632' },
  { id: 'pink', name: 'صورتی', hex: '#e4c3c5' },
  { id: 'black', name: 'مشکی', hex: '#1d1e21' },
];
export const swatchById = (id: string) => PALETTE.find((s) => s.id === id);
