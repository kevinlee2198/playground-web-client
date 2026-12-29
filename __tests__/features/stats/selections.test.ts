import { STAT_CATEGORIES } from "@/features/stats/categories";
import { describe, expect, it } from "vitest";
import {
  CATEGORY_KEYS,
  columnFieldsOf,
  GAME_PAGE_PATHS,
  saveDocumentOf,
  statFieldsOf,
} from "../../helpers/stat-fields";
import { compareSelections } from "../../helpers/selection-comparison";

describe.each(CATEGORY_KEYS)("what the game page reads of %s", (category) => {
  const { definition, typeName } = STAT_CATEGORIES[category];

  it("selects every field its definition uses", () => {
    const used = [...columnFieldsOf(category).flat(), ...Object.keys(definition.inputs)];

    expect(statFieldsOf(category)).toEqual(expect.arrayContaining(used));
  });

  it("selects the id, the version and the user of a row", () => {
    for (const end of [
      `/${typeName}.id`,
      `/${typeName}.version`,
      `/${typeName}.user/User.__typename`,
      `/${typeName}.user/User.id`,
      `/${typeName}.user/HiddenUser.__typename`,
    ]) {
      expect(GAME_PAGE_PATHS).toContainEqual(expect.stringMatching(new RegExp(`${RegExp.escape(end)}$`)));
    }
  });

  it("reads the same fields of a saved row as the game page", () => {
    const ofRow = (paths: string[]) =>
      paths.flatMap((path) => path.split(`/${typeName}.`)[1] ?? []).sort();
    const saveDocument = saveDocumentOf(category);
    const saved = ofRow(compareSelections(saveDocument, saveDocument).same);

    expect(saved).toEqual(ofRow(GAME_PAGE_PATHS));
  });
});
