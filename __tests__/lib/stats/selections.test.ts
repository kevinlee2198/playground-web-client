import { STAT_CATEGORIES } from "@/lib/stats/categories";
import { describe, expect, it } from "vitest";
import {
  CATEGORY_KEYS,
  columnFieldsOf,
  selectedPaths,
  statFieldsOf,
} from "../../helpers/stat-fields";

describe.each(CATEGORY_KEYS)("the read document of %s", (category) => {
  const { definition, typeName } = STAT_CATEGORIES[category];

  it("selects every field its definition uses", () => {
    const used = [...columnFieldsOf(category).flat(), ...Object.keys(definition.inputs)];

    expect(statFieldsOf(category)).toEqual(expect.arrayContaining(used));
  });

  it("selects the id, the version and the user of a row, and where the next page starts", () => {
    const paths = selectedPaths(category);

    for (const end of [
      `.node/${typeName}.id`,
      `.node/${typeName}.version`,
      `/${typeName}.user/User.__typename`,
      `/${typeName}.user/User.id`,
      `/${typeName}.user/User.displayName`,
      `/${typeName}.user/HiddenUser.__typename`,
      "/PageInfo.hasNextPage",
      "/PageInfo.endCursor",
    ]) {
      expect(paths).toContainEqual(expect.stringMatching(new RegExp(`${RegExp.escape(end)}$`)));
    }
  });

  it("takes the page as variables", () => {
    const paths = selectedPaths(category);

    expect(paths).toContainEqual(expect.stringMatching(/\(first: \$first\)$/));
    expect(paths).toContainEqual(expect.stringMatching(/\(after: \$after\)$/));
  });
});
