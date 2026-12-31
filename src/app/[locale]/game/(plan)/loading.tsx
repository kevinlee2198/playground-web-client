import { loadingForPerson } from "@/components/playground/page-for";
import { NewGameSkeleton } from "@/features/game-page/form/new-game-skeleton";

export default function PlanGameLoading() {
  return loadingForPerson(<NewGameSkeleton way="plan" />);
}
