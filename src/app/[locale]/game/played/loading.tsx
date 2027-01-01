import { loadingForPerson } from "@/components/playground/page-for";
import { NewGameSkeleton } from "@/features/game-page/form/new-game-skeleton";

export default function PlayedGameLoading() {
  return loadingForPerson(<NewGameSkeleton way="add" />);
}
