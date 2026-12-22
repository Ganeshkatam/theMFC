-- MFC Migration: 009_menu_item_descriptions.sql
-- Additive, repeatable migration adding a dedicated `description` column to `menu_items`
-- and backfilling accurate, dish-aware descriptions for existing rows missing one.

BEGIN;

ALTER TABLE menu_items ADD COLUMN IF NOT EXISTS description TEXT;

UPDATE menu_items m
SET description = CASE
  WHEN m.description IS NOT NULL AND btrim(m.description) <> '' THEN m.description
  WHEN m.category_id = 'sweets' THEN
    m.name || ' — traditional handcrafted Indian sweet prepared fresh in the MFC sweet kitchen.'
  WHEN m.category_id = 'namkeen' THEN
    m.name || ' — crisp, freshly fried savoury snack seasoned with balanced spices.'
  WHEN m.category_id = 'bakery' THEN
    m.name || ' — freshly baked daily in the MFC bakery using classic recipes.'
  WHEN m.category_id = 'cakes' THEN
    m.name || ' — freshly baked celebration cake crafted with soft sponge and rich frosting.'
  WHEN m.category_id = 'pastries' THEN
    m.name || ' — layered bakery pastry slice finished with smooth cream and classic toppings.'
  WHEN m.category_id = 'biryani' THEN
    m.name || ' — fragrant long-grain basmati rice layered with aromatic spices, slow-cooked in authentic MFC style.'
  WHEN m.category_id = 'curries' THEN
    m.name || ' — flavourful ' || CASE WHEN m.dietary = 'veg' THEN 'vegetarian' ELSE 'non-vegetarian' END || ' gravy simmered with freshly ground Indian spices.'
  WHEN m.category_id = 'roti-naans' THEN
    m.name || ' — freshly baked Indian flatbread served hot straight from the tandoor.'
  WHEN m.category_id = 'kababs' THEN
    m.name || ' — marinated ' || CASE WHEN m.dietary = 'veg' THEN 'vegetarian' ELSE 'non-vegetarian' END || ' tandoor specialty roasted to a smoky finish.'
  WHEN m.category_id = 'starters' THEN
    m.name || ' — hot, seasoned ' || CASE WHEN m.dietary = 'veg' THEN 'vegetarian' ELSE 'non-vegetarian' END || ' appetizer tossed fresh to order.'
  WHEN m.category_id = 'fried-chicken' THEN
    m.name || ' — golden, crispy seasoned fried chicken prepared fresh to order.'
  WHEN m.category_id = 'noodles' THEN
    m.name || ' — wok-tossed ' || CASE WHEN m.dietary = 'veg' THEN 'vegetarian' ELSE 'non-vegetarian' END || ' noodles with crisp vegetables and savoury Indo-Chinese sauces.'
  WHEN m.category_id = 'fried-rice' THEN
    m.name || ' — aromatic wok-tossed ' || CASE WHEN m.dietary = 'veg' THEN 'vegetarian' ELSE 'non-vegetarian' END || ' fried rice cooked with fresh seasonings and Indo-Chinese spices.'
  WHEN m.category_id = 'burgers' THEN
    m.name || ' — freshly toasted burger bun layered with a seasoned ' || CASE WHEN m.dietary = 'veg' THEN 'veg' ELSE 'chicken' END || ' patty, crisp toppings, and house sauce.'
  WHEN m.category_id = 'mocktails' THEN
    m.name || ' — chilled, refreshing non-alcoholic mocktail crafted fresh to order.'
  WHEN m.category_id = 'milkshakes' THEN
    m.name || ' — thick, chilled milkshake blended fresh to a smooth, creamy finish.'
  WHEN m.category_id = 'beverages' THEN
    m.name || ' — refreshing chilled beverage served cold.'
  ELSE
    m.name || ' — freshly prepared at MFC using classic recipes.'
END
WHERE description IS NULL OR btrim(description) = '';

COMMIT;
