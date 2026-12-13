export const clothingSizes = [
  { key: "eighth", grams: 3.5, size: "Small" },
  { key: "quarter", grams: 7, size: "Medium" },
  { key: "half", grams: 14, size: "Large" },
  { key: "ounce", grams: 28, size: "Extra Large" }
].map(option => ({
  ...option,
  shortLabel: option.grams + "g",
  label: option.size + " (" + option.grams + "g)"
}));

export function sizeLabel(grams = 3.5) {
  return clothingSizes.find(option => option.grams === Number(grams))?.label ?? grams + "g";
}

// Existing inventory records may still contain the original catalog copy.
export function clothingDescription(description) {
  if (!description || description === "Fresh flower from the current shelf.") {
    return "Cannabis-inspired clothing from Da Candy Shop.";
  }
  return description;
}
