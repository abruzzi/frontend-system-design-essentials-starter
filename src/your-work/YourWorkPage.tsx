import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LayoutGrid, Calendar, FileText, Activity as ActivityIcon } from "lucide-react";
import { YourWorkPageSkeleton } from "./YourWorkPageSkeleton.tsx";
import { useActivities } from "./useActivities.ts";

type BoardSummary = {
  id: string;
  name: string;
  description: string;
  cardCount: number;
  lastUpdated: string;
};

type BoardsResponse = {
  owned: BoardSummary[];
  collaborating: BoardSummary[];
};

function BoardCard({
  board,
  shared = false,
}: {
  board: BoardSummary;
  shared?: boolean;
}) {
  const formatDate = (dateString: string) => {
    const date = new Date(dateString);
    return date.toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    });
  };

  return (
    <Link
      to={`/board/${board.id}`}
      className="block bg-white rounded-lg border border-neutral-200 p-6 hover:shadow-lg transition-shadow hover:border-indigo-300"
    >
      <div className="flex items-start justify-between mb-3">
        <div className="flex items-center gap-2">
          <LayoutGrid className="h-5 w-5 text-indigo-600" />
          <h2 className="text-lg font-semibold text-neutral-900">
            {board.name}
          </h2>
        </div>
        {shared && (
          <span className="rounded-full bg-indigo-50 px-2 py-0.5 text-xs font-medium text-indigo-700">
            Shared
          </span>
        )}
      </div>
      <p className="text-sm text-neutral-600 mb-4 line-clamp-2">
        {board.description}
      </p>
      <div className="flex items-center gap-4 text-sm text-neutral-500">
        <div className="flex items-center gap-1">
          <FileText className="h-4 w-4" />
          <span>{board.cardCount} cards</span>
        </div>
        <div className="flex items-center gap-1">
          <Calendar className="h-4 w-4" />
          <span>Updated {formatDate(board.lastUpdated)}</span>
        </div>
      </div>
    </Link>
  );
}

export const YourWorkPage = () => {
  const [ownedBoards, setOwnedBoards] = useState<BoardSummary[]>([]);
  const [collaboratingBoards, setCollaboratingBoards] = useState<BoardSummary[]>(
    [],
  );
  const [loading, setLoading] = useState(true);
  const { activities, loading: activitiesLoading, error: activitiesError } =
    useActivities();

  useEffect(() => {
    fetch("/api/boards")
      .then((r) => r.json())
      .then((data: BoardsResponse | BoardSummary[]) => {
        if (Array.isArray(data)) {
          setOwnedBoards(data);
          setCollaboratingBoards([]);
        } else {
          setOwnedBoards(data.owned ?? []);
          setCollaboratingBoards(data.collaborating ?? []);
        }
        setLoading(false);
      })
      .catch((err) => {
        console.error("Failed to fetch boards", err);
        setLoading(false);
      });
  }, []);

  const formatActivityTimestamp = (timestamp: number | string) => {
    const date = new Date(timestamp);
    if (Number.isNaN(date.getTime())) return "";
    return date.toLocaleString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
      hour: "numeric",
      minute: "2-digit",
    });
  };

  const totalBoards = ownedBoards.length + collaboratingBoards.length;

  if (loading) {
    return <YourWorkPageSkeleton />;
  }

  return (
    <div className="flex-1 p-8">
        <div className="mx-auto max-w-6xl">
          <div className="mb-8">
            <h1 className="text-3xl font-bold text-neutral-900 mb-2">
              Your Work
            </h1>
            <p className="text-neutral-600">
              All your boards and projects in one place
            </p>
          </div>

          {ownedBoards.length > 0 && (
            <section className="mb-10">
              <h2 className="text-lg font-semibold text-neutral-900 mb-4">
                My boards
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {ownedBoards.map((board) => (
                  <BoardCard key={board.id} board={board} />
                ))}
              </div>
            </section>
          )}

          {collaboratingBoards.length > 0 && (
            <section className="mb-10">
              <h2 className="text-lg font-semibold text-neutral-900 mb-4">
                Boards I&apos;m collaborating on
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {collaboratingBoards.map((board) => (
                  <BoardCard key={board.id} board={board} shared />
                ))}
              </div>
            </section>
          )}

          {totalBoards === 0 && (
            <div className="text-center py-12">
              <LayoutGrid className="h-12 w-12 text-neutral-400 mx-auto mb-4" />
              <p className="text-neutral-600">No boards found</p>
            </div>
          )}

          <section className="mt-10">
            <div className="flex items-center gap-2 mb-4">
              <ActivityIcon className="h-5 w-5 text-indigo-600" />
              <h2 className="text-lg font-semibold text-neutral-900">
                Recent activity
              </h2>
            </div>

            <div className="bg-white rounded-lg border border-neutral-200">
              {activitiesLoading && (
                <div className="p-6 text-sm text-neutral-600">Loading activity...</div>
              )}

              {!activitiesLoading && activitiesError && (
                <div className="p-6 text-sm text-neutral-600">
                  Something went wrong loading activity
                </div>
              )}

              {!activitiesLoading && !activitiesError && activities.length === 0 && (
                <div className="p-6 text-sm text-neutral-600">
                  No recent activity
                </div>
              )}

              {!activitiesLoading && !activitiesError && activities.length > 0 && (
                <ul className="divide-y divide-neutral-200">
                  {activities.map((a, idx) => (
                    <li key={`${a.name}-${idx}`} className="p-6">
                      <div className="flex items-start justify-between gap-4">
                        <p className="text-sm text-neutral-900">{a.name}</p>
                        <p className="text-xs text-neutral-500 whitespace-nowrap">
                          {formatActivityTimestamp(a.timestamp)}
                        </p>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>
    </div>
  );
};
