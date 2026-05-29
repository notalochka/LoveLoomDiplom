import TinderCard from "react-tinder-card";
import { useMatchStore } from "../store/useMatchStore";
import { useEffect, useState } from "react";
import { getCountryNameByCode } from "../lib/countries";
import { getTopInterestTags } from "../lib/profileInterests";

const SwipeArea = () => {
  const { userProfiles, swipeRight, swipeLeft } = useMatchStore();
  const [countryNameByCode, setCountryNameByCode] = useState({});

  useEffect(() => {
    let isMounted = true;
    const load = async () => {
      const uniqueCodes = Array.from(
        new Set(
          userProfiles
            .map((u) => u?.location?.countryCode)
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
  }, [userProfiles]);

  const handleSwipe = (dir, user) => {
    if (dir === "right") swipeRight(user);
    else if (dir === "left") swipeLeft(user);
  };

  return (
    <div className="relative w-full max-w-sm h-[28rem]">
      {userProfiles.map((user) => (
        <TinderCard
          className="absolute shadow-none"
          key={user._id}
          onSwipe={(dir) => handleSwipe(dir, user)}
          swipeRequirementType="position"
          swipeThreshold={100}
          preventSwipe={["up", "down"]}
        >
          <div className="card bg-white w-96 h-[28rem] select-none rounded-lg overflow-hidden border border-gray-200">
            <figure className="px-4 pt-4 h-3/4">
              <img
                src={user.image || "/avatar.png"}
                alt={user.name}
                className="rounded-lg object-cover h-full pointer-events-none"
              />
            </figure>
            <div className="card-body bg-gradient-to-b from-white to-pink-50">
              <h2 className="card-title text-2xl text-gray-800">
                {user.name}, {user.age}
              </h2>
              {user.location?.countryCode && (
                <p className="text-sm text-gray-500">
                  {countryNameByCode[user.location.countryCode] ||
                    user.location.countryCode}
                </p>
              )}
              <p className="text-gray-600">{user.bio}</p>

              {user.profileInterests && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {getTopInterestTags(user.profileInterests, 6).map((tag) => (
                    <span
                      key={tag}
                      className="px-2 py-1 rounded-full text-xs bg-white border border-gray-200 text-gray-700"
                    >
                      {tag.replaceAll("_", " ")}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </TinderCard>
      ))}
    </div>
  );
};

export default SwipeArea;
