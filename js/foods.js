/* Alimentos comunes (valores aproximados por 100 g, o por la porción indicada).
   Sirven para registrar rápido sin internet. Para productos empaquetados usa el código de barras. */
'use strict';
// [nombre, kcal, proteína g, carbohidratos g, grasa g, porción típica en g, nombre de la porción]
const LOCAL_FOODS = [
  ['Arroz blanco cocido', 130, 2.7, 28, 0.3, 180, '1 taza'],
  ['Arroz integral cocido', 123, 2.7, 26, 1, 180, '1 taza'],
  ['Habichuelas guisadas', 120, 7, 18, 2.5, 180, '1 taza'],
  ['Moro de habichuelas', 165, 5, 28, 3.5, 200, '1 plato'],
  ['Locrio de pollo', 175, 9, 22, 5.5, 250, '1 plato'],
  ['Mangú (plátano majado)', 150, 1.3, 32, 2.5, 200, '1 porción'],
  ['Plátano verde hervido', 122, 1.3, 32, 0.4, 150, '1 plátano'],
  ['Plátano maduro frito', 260, 1.5, 40, 11, 100, '4-5 rodajas'],
  ['Tostones', 310, 1.5, 38, 17, 100, '4-5 tostones'],
  ['Yuca hervida', 160, 1.4, 38, 0.3, 150, '1 porción'],
  ['Batata hervida', 86, 1.6, 20, 0.1, 150, '1 batata mediana'],
  ['Papa hervida', 87, 1.9, 20, 0.1, 150, '1 papa mediana'],
  ['Pechuga de pollo a la plancha', 165, 31, 0, 3.6, 150, '1 pechuga'],
  ['Pollo guisado (con piel)', 215, 24, 2, 12, 150, '1 presa'],
  ['Pollo frito', 260, 26, 9, 14, 150, '1 presa'],
  ['Carne de res guisada', 200, 26, 3, 9, 120, '1 porción'],
  ['Carne molida 90/10', 176, 20, 0, 10, 120, '1 porción'],
  ['Cerdo guisado', 240, 25, 2, 15, 120, '1 porción'],
  ['Salami dominicano frito', 330, 13, 3, 30, 60, '3 rodajas'],
  ['Pescado blanco a la plancha', 110, 23, 0, 1.5, 150, '1 filete'],
  ['Salmón', 208, 20, 0, 13, 150, '1 filete'],
  ['Atún en agua (lata)', 116, 26, 0, 1, 120, '1 lata escurrida'],
  ['Huevo entero', 143, 12.6, 0.7, 9.5, 50, '1 huevo'],
  ['Clara de huevo', 52, 11, 0.7, 0.2, 33, '1 clara'],
  ['Queso blanco frito', 320, 20, 3, 25, 60, '2 lonjas'],
  ['Queso de freír (crudo)', 300, 20, 2, 24, 30, '1 lonja'],
  ['Queso mozzarella', 280, 28, 3, 17, 30, '1 lonja'],
  ['Yogur griego natural', 60, 10, 3.6, 0.4, 170, '1 vaso'],
  ['Leche entera', 61, 3.2, 4.8, 3.3, 240, '1 vaso'],
  ['Leche descremada', 34, 3.4, 5, 0.1, 240, '1 vaso'],
  ['Avena en hojuelas (cruda)', 380, 13, 67, 7, 40, '1/2 taza'],
  ['Pan de agua / pan sobao', 280, 9, 55, 2.5, 60, '1 pan'],
  ['Pan integral (rebanada)', 250, 12, 43, 3.5, 30, '1 rebanada'],
  ['Espaguetis cocidos', 158, 5.8, 31, 0.9, 200, '1 plato'],
  ['Ensalada verde (sin aderezo)', 20, 1.3, 3.5, 0.2, 100, '1 plato'],
  ['Aguacate', 160, 2, 8.5, 14.7, 100, '1/2 aguacate'],
  ['Guineo (banana)', 89, 1.1, 23, 0.3, 120, '1 guineo'],
  ['Manzana', 52, 0.3, 14, 0.2, 180, '1 manzana'],
  ['Naranja', 47, 0.9, 12, 0.1, 150, '1 naranja'],
  ['Mango', 60, 0.8, 15, 0.4, 200, '1 mango'],
  ['Piña', 50, 0.5, 13, 0.1, 150, '1 taza'],
  ['Lechosa (papaya)', 43, 0.5, 11, 0.3, 150, '1 taza'],
  ['Mantequilla de maní', 588, 25, 20, 50, 32, '2 cucharadas'],
  ['Maní tostado', 585, 24, 21, 50, 30, '1 puñado'],
  ['Almendras', 579, 21, 22, 50, 28, '1 puñado'],
  ['Aceite (oliva/vegetal)', 884, 0, 0, 100, 14, '1 cucharada'],
  ['Proteína whey (polvo)', 400, 80, 8, 6, 30, '1 scoop'],
  ['Empanada frita', 290, 8, 30, 15, 120, '1 empanada'],
  ['Quipe frito', 280, 12, 25, 15, 100, '1 quipe'],
  ['Chicharrón de pollo', 290, 24, 10, 17, 150, '1 porción'],
  ['Pizza (porción)', 266, 11, 33, 10, 110, '1 porción'],
  ['Hamburguesa sencilla', 250, 13, 30, 9, 110, '1 hamburguesa'],
  ['Papas fritas', 312, 3.4, 41, 15, 120, '1 porción'],
  ['Refresco (soda)', 42, 0, 10.6, 0, 355, '1 lata'],
  ['Jugo de naranja natural', 45, 0.7, 10, 0.2, 240, '1 vaso'],
  ['Morir soñando', 85, 2.5, 14, 2, 300, '1 vaso'],
  ['Café con azúcar', 30, 0.2, 7, 0, 120, '1 taza'],
  ['Cerveza', 43, 0.5, 3.6, 0, 355, '1 botella'],
  ['Habichuelas con dulce', 190, 4, 35, 4, 250, '1 taza'],
  ['Sancocho', 95, 6, 11, 3, 400, '1 plato'],
  ['Tortilla de huevo', 155, 11, 1.5, 11.5, 120, '2 huevos'],
];

/* ---------- Búsqueda en internet ----------
   Open Food Facts: productos empaquetados (código de barras y nombre), gratis, sin llave.
   USDA FoodData Central: alimentos genéricos (en inglés), con llave DEMO_KEY o la tuya. */
const FOOD_API = {
  async byBarcode(code) {
    const r = await fetch(`https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(code)}.json?fields=product_name,product_name_es,brands,nutriments,serving_quantity,serving_size`);
    if (!r.ok) throw new Error('No se pudo consultar Open Food Facts');
    const j = await r.json();
    if (j.status !== 1 || !j.product) return null;
    return this.fromOFF(j.product, code);
  },
  fromOFF(p, code) {
    const n = p.nutriments || {};
    const kcal = n['energy-kcal_100g'] ?? (n.energy_100g ? n.energy_100g / 4.184 : null);
    if (kcal == null) return null;
    const brand = Array.isArray(p.brands) ? p.brands[0] : p.brands ? String(p.brands).split(',')[0] : '';
    const name = (p.product_name_es || p.product_name || 'Producto') + (brand ? ' · ' + brand : '');
    return {
      name, src: 'Open Food Facts', code: code || p.code || '',
      kcal: +kcal || 0, p: +n.proteins_100g || 0, c: +n.carbohydrates_100g || 0, f: +n.fat_100g || 0,
      portion: +p.serving_quantity || 100, portionName: p.serving_size || '100 g',
    };
  },
  async searchOFF(q) {
    const r = await fetch(`https://search.openfoodfacts.org/search?q=${encodeURIComponent(q)}&page_size=15&fields=code,product_name,product_name_es,brands,nutriments,serving_quantity,serving_size`);
    if (!r.ok) throw new Error('Open Food Facts no respondió');
    const j = await r.json();
    return (j.hits || []).map(p => this.fromOFF(p, p.code)).filter(Boolean);
  },
  async searchUSDA(q, key) {
    const r = await fetch(`https://api.nal.usda.gov/fdc/v1/foods/search?api_key=${encodeURIComponent(key || 'DEMO_KEY')}&pageSize=12&dataType=Foundation,SR%20Legacy,Survey%20(FNDDS)&query=${encodeURIComponent(q)}`);
    if (r.status === 429) throw new Error('USDA: límite de búsquedas alcanzado (pon tu propia llave gratis en Ajustes)');
    if (!r.ok) throw new Error('USDA no respondió');
    const j = await r.json();
    const get = (f, ids) => { const x = (f.foodNutrients || []).find(n => ids.includes(n.nutrientNumber) || ids.includes(String(n.nutrientId))); return x ? +x.value || 0 : 0; };
    return (j.foods || []).map(f => ({
      name: f.description.charAt(0) + f.description.slice(1).toLowerCase(), src: 'USDA',
      kcal: get(f, ['208', '1008']), p: get(f, ['203', '1003']), c: get(f, ['205', '1005']), f: get(f, ['204', '1004']),
      portion: 100, portionName: '100 g',
    })).filter(x => x.kcal > 0);
  },
};
