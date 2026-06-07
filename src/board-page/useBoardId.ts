import { useParams } from "react-router-dom";

export function useBoardId(): string {
  const { id } = useParams<{ id: string }>();
  return id || "1";
}
