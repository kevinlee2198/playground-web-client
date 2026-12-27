import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { SportBadge } from "@/components/game/sport-badge";
import { SportType } from "@/graphql/enums.generated";
import { renderWithMessages } from "../../helpers/render-with-messages";
import { unknownSport } from "../../helpers/unknown-sport";

const NAMES: Record<SportType, string> = {
  BASKETBALL: "Basketball",
  TENNIS: "Tennis",
  FOOTBALL: "Football",
  PICKLEBALL: "Pickleball",
  BASEBALL: "Baseball",
  VOLLEYBALL: "Volleyball",
  SOCCER: "Soccer",
};

describe("SportBadge", () => {
  it.each(Object.values(SportType))("names %s and wears its own colours", (sport) => {
    renderWithMessages(<SportBadge sportType={sport} />);

    const colour = `sport-${sport.toLowerCase()}`;
    expect(screen.getByRole("img", { name: NAMES[sport] })).toHaveClass(
      `bg-${colour}`,
      `text-${colour}-foreground`,
    );
  });

  it("contains an SVG icon", () => {
    const { container } = renderWithMessages(<SportBadge sportType={SportType.TENNIS} />);
    const svg = container.querySelector("svg");
    expect(svg).toBeInTheDocument();
  });

  it("does not show label text by default", () => {
    renderWithMessages(<SportBadge sportType={SportType.BASKETBALL} />);
    expect(screen.queryByText("Basketball")).not.toBeInTheDocument();
  });

  it("shows label text when showLabel is true", () => {
    renderWithMessages(<SportBadge sportType={SportType.BASKETBALL} showLabel />);
    expect(screen.getByText("Basketball")).toBeInTheDocument();
  });

  it("renders nothing for a sport it does not know", () => {
    const { container } = renderWithMessages(
      <SportBadge sportType={unknownSport.sportType} showLabel />,
    );
    expect(container).toBeEmptyDOMElement();
  });

  it("applies custom className", () => {
    renderWithMessages(<SportBadge sportType={SportType.FOOTBALL} className="my-custom" />);
    const pill = screen.getByLabelText("Football");
    expect(pill.className).toContain("my-custom");
  });
});
