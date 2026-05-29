import { useEffect, useState } from "react";
import { X, Loader, Heart, MessageCircle } from "lucide-react";
import { Link } from "react-router-dom";
import { useMatchStore } from "../store/useMatchStore";
import { useChatUiStore } from "../store/useChatUiStore";
import { usePresenceStore } from "../store/usePresenceStore";
import PresenceDot from "./PresenceDot";
import { getCountryNameByCode } from "../lib/countries";
import { getTopInterestTags } from "../lib/profileInterests";

const SideBar = () => {
  const [isOpen, setIsOpen] = useState(false);
  const toggleSidebar = () => setIsOpen(!isOpen);

  const { getMyMatches, matches, isLoadingMyMatches } = useMatchStore();
  const unreadByPartnerId = useChatUiStore((s) => s.unreadByPartnerId);
  const onlineByUserId = usePresenceStore((s) => s.onlineByUserId);
  const [countryNameByCode, setCountryNameByCode] = useState({});

  useEffect(() => {
    getMyMatches();
  }, [getMyMatches]);

  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      const uniqueCodes = Array.from(
        new Set(
          matches
            .map((m) => m?.location?.countryCode)
            .filter((c) => typeof c === "string" && c.length > 0)
        )
      );

      const entries = await Promise.all(
        uniqueCodes.map(async (code) => [code, await getCountryNameByCode(code)])
      );

      if (!isMounted) return;
      setCountryNameByCode((prev) => ({ ...prev, ...Object.fromEntries(entries) }));
    };

    load();
    return () => {
      isMounted = false;
    };
  }, [matches]);

  return (
    <>
      <div
        className={`fixed inset-y-0 left-0 z-10 w-64 bg-white shadow-md overflow-hidden transition-transform duration-300 ease-in-out ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        } lg:translate-x-0 lg:static lg:w-1/4`}
      >
        <div className="flex flex-col h-full">
          {/* Header */}
          <div className="p-4 pb-[27px] border-b border-pink-200 flex justify-between items-center">
            <h2 className="text-xl font-bold text-red-600">Matches</h2>
            <button
              className="lg:hidden p-1 text-gray-500 hover:text-gray-700 focus:outline-none"
              onClick={toggleSidebar}
            >
              <X size={24} />
            </button>
          </div>

          <div className="flex-grow overflow-y-auto p-4 z-10 relative">
            {isLoadingMyMatches ? (
              <LoadingState />
            ) : matches.length === 0 ? (
              <NoMatchesFound />
            ) : (
              matches.map((match) => {
                const unread = unreadByPartnerId[String(match._id)] || 0;
                const online = Boolean(onlineByUserId[String(match._id)]);
                return (
                <Link key={match._id} to={`/chat/${match._id}`}>
                  <div className="relative flex items-center mb-4 cursor-pointer hover:bg-red-50 p-2 rounded-lg transition-colors duration-300">
                    <div className="relative mr-3 shrink-0">
                      <img
                        src={match.image || "/avatar.png"}
                        alt="User avatar"
                        className="size-12 object-cover rounded-full border-2 border-red-300"
                      />
                      <PresenceDot
                        online={online}
                        className="absolute bottom-0 right-0 h-3 w-3"
                      />
                      {unread > 0 ? (
                        <span
                          className="absolute -right-1 -top-1 flex h-[1.125rem] min-w-[1.125rem] items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold leading-none text-white ring-2 ring-white"
                          aria-label={`${unread} unread messages`}
                        >
                          {unread > 99 ? "99+" : unread}
                        </span>
                      ) : null}
                    </div>

                    <div className="min-w-0 flex-1">
                      <h3 className="font-semibold text-gray-800 truncate">
                        {match.name}
                      </h3>

                      {(match.location?.countryCode ||
                        match.profileInterests) && (
                        <div className="mt-0.5 text-xs text-gray-500">
                          {match.location?.countryCode && (
                            <span>
                              {countryNameByCode[match.location.countryCode] ||
                                match.location.countryCode}
                            </span>
                          )}
                          {match.profileInterests && (
                            <span className="ml-2">
                              {getTopInterestTags(match.profileInterests, 3)
                                .map((t) => t.replaceAll("_", " "))
                                .join(" • ")}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                </Link>
                );
              })
            )}
          </div>
        </div>
      </div>

      <button
        className="lg:hidden fixed top-4 left-4 p-2 bg-red-300 text-white rounded-md z-0"
        onClick={toggleSidebar}
      >
        <MessageCircle size={24} />
      </button>
    </>
  );
};

export default SideBar;

const NoMatchesFound = () => (
  <div className="flex flex-col items-center justify-center h-full text-center">
    <Heart className="text-red-400 mb-4" size={48} />
    <h3 className="text-xl font-semibold text-gray-700 mb-2">No Matches Yet</h3>
    <p className="text-gray-500 max-w-xs">
      Don&apos;t worry! Your perfect match is just around the corner. Keep
      swiping!
    </p>
  </div>
);

const LoadingState = () => (
  <div className="flex flex-col items-center justify-center h-full text-center">
    <Loader className="text-red-500 mb-4 animate-spin" size={48} />
    <h3 className="text-xl font-semibold text-gray-700 mb-2">
      Loading Matches
    </h3>
    <p className="text-gray-500 max-w-xs">
      We&apos;re finding your perfect matches. This might take a moment...
    </p>
  </div>
);
