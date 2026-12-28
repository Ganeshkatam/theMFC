/**
 * MFC V1 Centralized Effective-Price & Availability Resolver (Batch 3 + Stock).
 *
 * Strict precedence (never hardcoded, never trusts client-submitted prices):
 *  Item availability:
 *    global menu_items.available
 *    AND (branch override available ?? true)
 *    AND (branch override visible ?? true)
 *    AND (branch stock_qty IS NULL OR branch stock_qty > 0)
 *  Item rate:
 *    branch_menu_item_overrides.override_rate ?? menu_items.rate
 *  Variant availability:
 *    itemAvailable
 *    AND (variant.available ?? true)
 *    AND (branch_variant_overrides.available ?? true)
 *    AND (variant stock_qty IS NULL OR variant stock_qty > 0)
 *  Variant rate:
 *    1. branch_variant_overrides.override_rate
 *    2. menu_item_variants.override_rate
 *    3. effectiveItemRate !== null ? Math.round(effectiveItemRate * variant.multiplier) : null
 */

export function resolveEffectiveItem({
  item,
  itemOverride = null,
  variantOverridesById = null,
}) {
  const globalAvailable = Boolean(item?.available);
  const visible = itemOverride?.visible !== undefined ? Boolean(itemOverride.visible) : true;
  const branchAvailable =
    itemOverride?.available !== undefined && itemOverride?.available !== null
      ? Boolean(itemOverride.available)
      : true;
  const stockQty =
    itemOverride?.stockQty !== undefined && itemOverride?.stockQty !== null
      ? Number(itemOverride.stockQty)
      : null;
  const lowStockThreshold =
    itemOverride?.lowStockThreshold !== undefined && itemOverride?.lowStockThreshold !== null
      ? Number(itemOverride.lowStockThreshold)
      : 5;
  const itemInStock = stockQty === null || stockQty > 0;
  const effectiveAvailable = globalAvailable && branchAvailable && visible && itemInStock;

  const hasItemRateOverride =
    itemOverride &&
    itemOverride.overrideRate !== undefined &&
    itemOverride.overrideRate !== null;
  const effectiveRate = hasItemRateOverride
    ? Number(itemOverride.overrideRate)
    : item?.rate !== null && item?.rate !== undefined
      ? Number(item.rate)
      : null;

  const rawVariants = Array.isArray(item?.variants) ? item.variants : [];
  const effectiveVariants = rawVariants.map((v) => {
    const vOverride =
      variantOverridesById && v.id !== undefined
        ? variantOverridesById.get(String(v.id)) ?? null
        : null;

    const globalVarAvailable = v.available !== undefined ? Boolean(v.available) : true;
    const branchVarAvailable =
      vOverride?.available !== undefined && vOverride?.available !== null
        ? Boolean(vOverride.available)
        : true;
    const vStockQty =
      vOverride?.stockQty !== undefined && vOverride?.stockQty !== null
        ? Number(vOverride.stockQty)
        : null;
    const vLowStockThreshold =
      vOverride?.lowStockThreshold !== undefined && vOverride?.lowStockThreshold !== null
        ? Number(vOverride.lowStockThreshold)
        : 5;
    const varInStock = vStockQty === null || vStockQty > 0;
    const varAvailable =
      effectiveAvailable && globalVarAvailable && branchVarAvailable && varInStock;

    let varRate = null;
    let priceSource = "unlisted";
    if (
      vOverride &&
      vOverride.overrideRate !== undefined &&
      vOverride.overrideRate !== null
    ) {
      varRate = Number(vOverride.overrideRate);
      priceSource = "branch-variant-override";
    } else if (v.overrideRate !== undefined && v.overrideRate !== null) {
      varRate = Number(v.overrideRate);
      priceSource = "global-variant-override";
    } else if (effectiveRate !== null) {
      varRate = Math.round(effectiveRate * Number(v.multiplier));
      priceSource = hasItemRateOverride ? "branch-item-override" : "global-item-rate";
    }

    return {
      ...v,
      available: varAvailable,
      stockQty: vStockQty,
      lowStockThreshold: vLowStockThreshold,
      effectiveRate: varRate,
      priceSource,
    };
  });

  return {
    ...item,
    globalRate: item?.rate ?? null,
    globalAvailable,
    visible,
    available: effectiveAvailable,
    stockQty,
    lowStockThreshold,
    rate: effectiveRate,
    priceSource: hasItemRateOverride
      ? "branch-item-override"
      : effectiveRate !== null
        ? "global-item-rate"
        : "unlisted",
    ...(effectiveVariants.length > 0 ? { variants: effectiveVariants } : {}),
  };
}

export function resolveEffectiveLinePrice({
  item,
  itemOverride = null,
  variantOverridesById = null,
  packMultiplier = undefined,
  quantity = 1,
}) {
  const qty = Number.isInteger(Number(quantity)) && Number(quantity) > 0 ? Number(quantity) : 1;
  const effective = resolveEffectiveItem({
    item,
    itemOverride,
    variantOverridesById,
  });

  if (!effective.visible) {
    return {
      ok: false,
      status: 409,
      code: "ITEM_NOT_SOLD_AT_BRANCH",
      error: `${item.name} is not sold at this branch.`,
    };
  }
  if (effective.stockQty !== null && effective.stockQty <= 0) {
    return {
      ok: false,
      status: 409,
      code: "INSUFFICIENT_STOCK",
      error: `${item.name} is out of stock.`,
    };
  }
  if (!effective.available) {
    return {
      ok: false,
      status: 409,
      code: "ITEM_UNAVAILABLE",
      error: `${item.name} is currently unavailable.`,
    };
  }
  if (effective.stockQty !== null && effective.stockQty < qty) {
    return {
      ok: false,
      status: 409,
      code: "INSUFFICIENT_STOCK",
      error: `Only ${effective.stockQty} left for ${item.name}.`,
    };
  }

  // No variant / default 1× unit
  if (
    packMultiplier === undefined ||
    packMultiplier === null ||
    Number(packMultiplier) === 1
  ) {
    // If there is an explicit 1× variant with an override, honor its precedence!
    const unitVariant = Array.isArray(effective.variants)
      ? effective.variants.find((v) => Number(v.multiplier) === 1)
      : null;

    if (unitVariant) {
      if (unitVariant.stockQty !== null && unitVariant.stockQty <= 0) {
        return {
          ok: false,
          status: 409,
          code: "INSUFFICIENT_STOCK",
          error: `${item.name} (${unitVariant.label}) is out of stock.`,
        };
      }
      if (!unitVariant.available) {
        return {
          ok: false,
          status: 409,
          code: "ITEM_UNAVAILABLE",
          error: `${item.name} (${unitVariant.label}) is currently unavailable.`,
        };
      }
      if (unitVariant.stockQty !== null && unitVariant.stockQty < qty) {
        return {
          ok: false,
          status: 409,
          code: "INSUFFICIENT_STOCK",
          error: `Only ${unitVariant.stockQty} left for ${item.name} (${unitVariant.label}).`,
        };
      }
      return {
        ok: true,
        variantId: unitVariant.id !== undefined ? Number(unitVariant.id) : null,
        unitRate: unitVariant.effectiveRate,
        unit: unitVariant.label,
        multiplier: 1,
        priceSource: unitVariant.priceSource,
      };
    }

    return {
      ok: true,
      variantId: null,
      unitRate: effective.rate,
      unit: item.unit,
      multiplier: 1,
      priceSource: effective.priceSource,
    };
  }

  const mult = Number(packMultiplier);
  const matched = Array.isArray(effective.variants)
    ? effective.variants.find((v) => Number(v.multiplier) === mult)
    : null;
  if (!matched) {
    return {
      ok: false,
      status: 400,
      error: `Invalid pack size selected for ${item.name}.`,
    };
  }
  if (matched.stockQty !== null && matched.stockQty <= 0) {
    return {
      ok: false,
      status: 409,
      code: "INSUFFICIENT_STOCK",
      error: `${item.name} (${matched.label}) is out of stock.`,
    };
  }
  if (!matched.available) {
    return {
      ok: false,
      status: 409,
      code: "ITEM_UNAVAILABLE",
      error: `${item.name} (${matched.label}) is currently unavailable.`,
    };
  }
  if (matched.stockQty !== null && matched.stockQty < qty) {
    return {
      ok: false,
      status: 409,
      code: "INSUFFICIENT_STOCK",
      error: `Only ${matched.stockQty} left for ${item.name} (${matched.label}).`,
    };
  }

  return {
    ok: true,
    variantId: matched.id !== undefined ? Number(matched.id) : null,
    unitRate: matched.effectiveRate,
    unit: matched.label,
    multiplier: mult,
    priceSource: matched.priceSource,
  };
}
