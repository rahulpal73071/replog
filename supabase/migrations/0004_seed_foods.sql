-- Seed Reference Food Database (user_id = NULL)
-- All values are clearly labeled reference estimates for common Indian & general fitness foods.

insert into public.foods (user_id, name, brand, category, serving_size, serving_unit, calories, protein_g, carbs_g, fats_g, fiber_g, source_note)
values
  -- Indian Staples & Grains
  (null, 'Whole Wheat Roti / Chapati (1 medium)', 'Reference', 'Grains & Breads', 40, 'g', 105, 3.2, 20.5, 1.2, 2.8, 'Reference nutritional estimate (IFCT-style homemade chapati without ghee; verify recipe)'),
  (null, 'Whole Wheat Roti with 1/2 tsp Ghee', 'Reference', 'Grains & Breads', 43, 'g', 128, 3.2, 20.5, 3.7, 2.8, 'Reference nutritional estimate (chapati with light ghee; verify portion)'),
  (null, 'Cooked White Rice', 'Reference', 'Grains & Breads', 100, 'g', 130, 2.7, 28.2, 0.3, 0.4, 'Reference nutritional estimate (USDA/IFCT cooked plain white rice)'),
  (null, 'Cooked Basmati Rice', 'Reference', 'Grains & Breads', 100, 'g', 121, 3.5, 25.2, 0.4, 0.4, 'Reference nutritional estimate (cooked basmati rice)'),
  (null, 'Cooked Brown Rice', 'Reference', 'Grains & Breads', 100, 'g', 123, 2.7, 25.6, 1.0, 1.6, 'Reference nutritional estimate (cooked long-grain brown rice)'),
  (null, 'Rolled Oats (Dry)', 'Reference', 'Grains & Breads', 40, 'g', 152, 5.4, 27.0, 2.7, 4.0, 'Reference nutritional estimate (dry rolled oats per 40g)'),
  (null, 'Rolled Oats (Dry, 100g)', 'Reference', 'Grains & Breads', 100, 'g', 379, 13.5, 67.7, 6.5, 10.1, 'Reference nutritional estimate (dry rolled oats per 100g)'),
  (null, 'Poha (Cooked Vegetable Poha)', 'Reference', 'Indian Meals', 150, 'g', 180, 3.5, 34.0, 3.5, 2.2, 'Reference nutritional estimate (home-cooked flattened rice with moderate oil)'),
  (null, 'Idli (1 medium piece)', 'Reference', 'Indian Meals', 45, 'g', 58, 2.0, 12.0, 0.2, 0.6, 'Reference nutritional estimate (steamed fermented rice-lentil idli)'),
  (null, 'Plain Dosa (1 medium)', 'Reference', 'Indian Meals', 85, 'g', 165, 4.0, 28.0, 4.0, 1.2, 'Reference nutritional estimate (plain dosa with light oil)'),
  (null, 'Whole Wheat Bread (1 slice)', 'Reference', 'Grains & Breads', 30, 'g', 75, 3.0, 13.8, 1.0, 1.9, 'Reference nutritional estimate (verify package label)'),
  (null, 'White Bread (1 slice)', 'Reference', 'Grains & Breads', 28, 'g', 74, 2.4, 13.8, 0.9, 0.8, 'Reference nutritional estimate (verify package label)'),
  (null, 'Quinoa (Cooked)', 'Reference', 'Grains & Breads', 100, 'g', 120, 4.4, 21.3, 1.9, 2.8, 'Reference nutritional estimate (USDA cooked quinoa)'),

  -- Dal & Legumes
  (null, 'Toor / Arhar Dal (Cooked)', 'Reference', 'Dal & Legumes', 150, 'g', 148, 7.8, 21.0, 3.2, 5.2, 'Reference nutritional estimate (home-cooked yellow dal with light tadka)'),
  (null, 'Moong Dal (Cooked)', 'Reference', 'Dal & Legumes', 150, 'g', 135, 8.6, 20.0, 2.0, 4.8, 'Reference nutritional estimate (cooked yellow moong dal)'),
  (null, 'Masoor Dal (Cooked)', 'Reference', 'Dal & Legumes', 150, 'g', 142, 9.0, 21.5, 2.2, 5.5, 'Reference nutritional estimate (cooked red lentil dal)'),
  (null, 'Rajma / Kidney Beans Curry (Cooked)', 'Reference', 'Dal & Legumes', 150, 'g', 175, 8.5, 25.0, 4.2, 6.4, 'Reference nutritional estimate (home-style rajma curry)'),
  (null, 'Chole / Chickpeas Curry (Cooked)', 'Reference', 'Dal & Legumes', 150, 'g', 195, 8.2, 27.5, 5.5, 6.5, 'Reference nutritional estimate (home-style chickpea curry)'),
  (null, 'Boiled Chickpeas / Kabuli Chana', 'Reference', 'Dal & Legumes', 100, 'g', 164, 8.9, 27.4, 2.6, 7.6, 'Reference nutritional estimate (plain boiled chickpeas)'),
  (null, 'Moong Sprouts (Raw/Steamed)', 'Reference', 'Dal & Legumes', 100, 'g', 62, 6.2, 9.5, 0.4, 2.8, 'Reference nutritional estimate (sprouted green moong)'),
  (null, 'Besan Chilla (1 medium)', 'Reference', 'Indian Meals', 75, 'g', 145, 7.0, 17.5, 5.0, 3.2, 'Reference nutritional estimate (chickpea flour savory pancake)'),

  -- High-Protein Vegetarian & Dairy
  (null, 'Paneer (Regular)', 'Reference', 'Dairy & Protein', 100, 'g', 265, 18.3, 3.4, 20.8, 0.0, 'Reference nutritional estimate (standard full-fat paneer; verify brand label)'),
  (null, 'Low-Fat Paneer', 'Reference', 'Dairy & Protein', 100, 'g', 180, 20.0, 3.5, 9.5, 0.0, 'Reference nutritional estimate (low-fat paneer; verify brand label)'),
  (null, 'Soya Chunks (Dry)', 'Reference', 'Protein', 50, 'g', 172, 26.0, 16.5, 0.3, 6.5, 'Reference nutritional estimate (textured soy chunks dry weight; verify package)'),
  (null, 'Soya Chunks (Boiled & Squeezed)', 'Reference', 'Protein', 100, 'g', 115, 17.3, 11.0, 0.2, 4.3, 'Reference nutritional estimate (rehydrated drained soya chunks)'),
  (null, 'Tofu (Firm)', 'Reference', 'Protein', 100, 'g', 144, 15.8, 2.8, 8.7, 2.3, 'Reference nutritional estimate (firm tofu; verify package label)'),
  (null, 'Whole Milk (Cow)', 'Reference', 'Dairy & Protein', 250, 'ml', 152, 8.0, 11.8, 8.2, 0.0, 'Reference nutritional estimate (1 cup cow whole milk)'),
  (null, 'Toned / Skim Milk', 'Reference', 'Dairy & Protein', 250, 'ml', 110, 8.2, 12.2, 3.0, 0.0, 'Reference nutritional estimate (1 cup toned/low-fat milk; verify carton)'),
  (null, 'Plain Curd / Dahi (Whole Milk)', 'Reference', 'Dairy & Protein', 100, 'g', 62, 3.5, 4.7, 3.3, 0.0, 'Reference nutritional estimate (plain homemade/packaged curd)'),
  (null, 'Low-Fat Curd / Dahi', 'Reference', 'Dairy & Protein', 100, 'g', 46, 4.0, 4.8, 1.2, 0.0, 'Reference nutritional estimate (low-fat plain dahi)'),
  (null, 'Greek Yogurt / Hung Curd (Plain)', 'Reference', 'Dairy & Protein', 100, 'g', 75, 9.5, 4.0, 2.2, 0.0, 'Reference nutritional estimate (unsweetened strained yogurt; verify label)'),
  (null, 'Whey Protein Concentrate (1 scoop)', 'Reference', 'Supplements', 32, 'g', 124, 24.0, 3.0, 1.8, 0.5, 'Reference nutritional estimate (typical 32g scoop; verify your tub label)'),
  (null, 'Whey Protein Isolate (1 scoop)', 'Reference', 'Supplements', 30, 'g', 112, 26.5, 1.0, 0.4, 0.0, 'Reference nutritional estimate (typical 30g isolate scoop; verify label)'),
  (null, 'Sattu (Roasted Bengal Gram Flour)', 'Reference', 'Protein', 30, 'g', 118, 6.8, 18.5, 1.7, 3.8, 'Reference nutritional estimate (30g sattu powder)'),

  -- Eggs, Poultry & Fish
  (null, 'Whole Egg (Boiled, 1 large)', 'Reference', 'Eggs & Meat', 50, 'g', 72, 6.3, 0.4, 4.8, 0.0, 'Reference nutritional estimate (1 large whole egg ~50g edible)'),
  (null, 'Egg White (1 large)', 'Reference', 'Eggs & Meat', 33, 'g', 17, 3.6, 0.2, 0.1, 0.0, 'Reference nutritional estimate (1 large egg white)'),
  (null, '2 Whole Eggs Omelette (Light Oil)', 'Reference', 'Eggs & Meat', 110, 'g', 180, 12.6, 1.2, 13.5, 0.0, 'Reference nutritional estimate (2 whole eggs cooked with ~1 tsp oil)'),
  (null, 'Chicken Breast (Raw, Boneless Skinless)', 'Reference', 'Eggs & Meat', 100, 'g', 120, 22.5, 0.0, 2.6, 0.0, 'Reference nutritional estimate (raw skinless boneless chicken breast)'),
  (null, 'Chicken Breast (Cooked / Grilled)', 'Reference', 'Eggs & Meat', 100, 'g', 165, 31.0, 0.0, 3.6, 0.0, 'Reference nutritional estimate (cooked plain chicken breast)'),
  (null, 'Chicken Thigh (Cooked, Skinless)', 'Reference', 'Eggs & Meat', 100, 'g', 195, 25.0, 0.0, 10.0, 0.0, 'Reference nutritional estimate (cooked skinless boneless thigh)'),
  (null, 'Rohu / White Fish Fillet (Cooked)', 'Reference', 'Eggs & Meat', 100, 'g', 128, 22.0, 0.0, 3.8, 0.0, 'Reference nutritional estimate (plain grilled/steamed fish fillet)'),
  (null, 'Salmon (Cooked)', 'Reference', 'Eggs & Meat', 100, 'g', 206, 22.1, 0.0, 12.4, 0.0, 'Reference nutritional estimate (USDA cooked Atlantic salmon)'),

  -- Fruits
  (null, 'Banana (1 medium)', 'Reference', 'Fruits', 118, 'g', 105, 1.3, 27.0, 0.4, 3.1, 'Reference nutritional estimate (1 medium peeled banana)'),
  (null, 'Apple (1 medium)', 'Reference', 'Fruits', 182, 'g', 95, 0.5, 25.1, 0.3, 4.4, 'Reference nutritional estimate (1 medium fresh apple)'),
  (null, 'Mango (Diced)', 'Reference', 'Fruits', 100, 'g', 60, 0.8, 15.0, 0.4, 1.6, 'Reference nutritional estimate (fresh mango pulp)'),
  (null, 'Papaya (Diced)', 'Reference', 'Fruits', 100, 'g', 43, 0.5, 10.8, 0.3, 1.7, 'Reference nutritional estimate (fresh ripe papaya)'),
  (null, 'Watermelon (Diced)', 'Reference', 'Fruits', 150, 'g', 46, 0.9, 11.3, 0.2, 0.6, 'Reference nutritional estimate (fresh watermelon)'),
  (null, 'Orange (1 medium)', 'Reference', 'Fruits', 131, 'g', 62, 1.2, 15.4, 0.2, 3.1, 'Reference nutritional estimate (1 medium navel/mandarin orange)'),
  (null, 'Guava (1 medium)', 'Reference', 'Fruits', 100, 'g', 68, 2.6, 14.3, 1.0, 5.4, 'Reference nutritional estimate (fresh guava)'),
  (null, 'Pomegranate Arils', 'Reference', 'Fruits', 100, 'g', 83, 1.7, 18.7, 1.2, 4.0, 'Reference nutritional estimate (fresh pomegranate seeds)'),
  (null, 'Dates / Khajoor (2 pieces)', 'Reference', 'Fruits', 16, 'g', 45, 0.4, 12.0, 0.0, 1.1, 'Reference nutritional estimate (2 pitted dates)'),

  -- Vegetables
  (null, 'Spinach / Palak (Raw)', 'Reference', 'Vegetables', 100, 'g', 23, 2.9, 3.6, 0.4, 2.2, 'Reference nutritional estimate (raw fresh spinach)'),
  (null, 'Broccoli (Steamed/Raw)', 'Reference', 'Vegetables', 100, 'g', 34, 2.8, 6.6, 0.4, 2.6, 'Reference nutritional estimate (fresh broccoli florets)'),
  (null, 'Boiled Potato', 'Reference', 'Vegetables', 100, 'g', 87, 1.9, 20.1, 0.1, 1.8, 'Reference nutritional estimate (plain boiled potato without skin)'),
  (null, 'Boiled Sweet Potato', 'Reference', 'Vegetables', 100, 'g', 90, 2.0, 20.7, 0.2, 3.3, 'Reference nutritional estimate (baked/boiled sweet potato)'),
  (null, 'Tomato (Fresh)', 'Reference', 'Vegetables', 100, 'g', 18, 0.9, 3.9, 0.2, 1.2, 'Reference nutritional estimate (raw red tomato)'),
  (null, 'Onion (Raw)', 'Reference', 'Vegetables', 100, 'g', 40, 1.1, 9.3, 0.1, 1.7, 'Reference nutritional estimate (raw onion)'),
  (null, 'Cucumber (Fresh)', 'Reference', 'Vegetables', 100, 'g', 15, 0.7, 3.6, 0.1, 0.5, 'Reference nutritional estimate (fresh cucumber)'),
  (null, 'Carrot (Raw)', 'Reference', 'Vegetables', 100, 'g', 41, 0.9, 9.6, 0.2, 2.8, 'Reference nutritional estimate (raw carrots)'),
  (null, 'Cauliflower / Gobhi (Raw/Steamed)', 'Reference', 'Vegetables', 100, 'g', 25, 1.9, 5.0, 0.3, 2.0, 'Reference nutritional estimate (plain cauliflower)'),
  (null, 'Green Peas / Matar (Boiled)', 'Reference', 'Vegetables', 100, 'g', 84, 5.4, 15.6, 0.2, 5.5, 'Reference nutritional estimate (boiled green peas)'),
  (null, 'Bhindi / Okra (Stir-fried Light Oil)', 'Reference', 'Vegetables', 100, 'g', 68, 2.0, 7.5, 3.5, 3.2, 'Reference nutritional estimate (lightly cooked okra sabzi)'),

  -- Nuts, Seeds, Fats & Snacks
  (null, 'Peanut Butter (Natural, 1 tbsp)', 'Reference', 'Fats & Nuts', 16, 'g', 95, 4.0, 3.2, 8.0, 1.2, 'Reference nutritional estimate (1 level tbsp ~16g unsweetened peanut butter)'),
  (null, 'Peanut Butter (Natural, 32g / 2 tbsp)', 'Reference', 'Fats & Nuts', 32, 'g', 190, 8.0, 6.4, 16.0, 2.4, 'Reference nutritional estimate (2 tbsp ~32g peanut butter; verify jar)'),
  (null, 'Almonds (10 whole / ~12g)', 'Reference', 'Fats & Nuts', 12, 'g', 70, 2.5, 2.6, 6.0, 1.5, 'Reference nutritional estimate (10 raw/soaked almonds)'),
  (null, 'Walnuts (15g)', 'Reference', 'Fats & Nuts', 15, 'g', 98, 2.3, 2.1, 9.8, 1.0, 'Reference nutritional estimate (raw walnut halves)'),
  (null, 'Chia Seeds (1 tbsp / 12g)', 'Reference', 'Fats & Nuts', 12, 'g', 58, 2.0, 5.0, 3.7, 4.1, 'Reference nutritional estimate (dry chia seeds)'),
  (null, 'Roasted Makhana / Fox Nuts', 'Reference', 'Snacks', 30, 'g', 105, 2.9, 23.0, 0.2, 2.2, 'Reference nutritional estimate (dry roasted plain makhana)'),
  (null, 'Roasted Peanuts', 'Reference', 'Fats & Nuts', 30, 'g', 175, 7.3, 6.4, 14.8, 2.5, 'Reference nutritional estimate (dry roasted peanuts)'),
  (null, 'Desi Ghee (1 tsp)', 'Reference', 'Fats & Nuts', 5, 'g', 45, 0.0, 0.0, 5.0, 0.0, 'Reference nutritional estimate (1 tsp clarified butter)'),
  (null, 'Cooking Oil / Olive Oil (1 tsp)', 'Reference', 'Fats & Nuts', 5, 'ml', 44, 0.0, 0.0, 5.0, 0.0, 'Reference nutritional estimate (1 tsp vegetable or olive oil)'),
  (null, 'Honey (1 tsp)', 'Reference', 'Snacks', 7, 'g', 21, 0.0, 5.8, 0.0, 0.0, 'Reference nutritional estimate (1 tsp natural honey)'),
  (null, 'Tender Coconut Water', 'Reference', 'Beverages', 250, 'ml', 48, 1.8, 9.3, 0.5, 2.5, 'Reference nutritional estimate (fresh coconut water 250ml)'),
  (null, 'Black Coffee (Unsweetened)', 'Reference', 'Beverages', 200, 'ml', 2, 0.3, 0.0, 0.0, 0.0, 'Reference nutritional estimate (plain brewed coffee without milk or sugar)')
on conflict do nothing;
