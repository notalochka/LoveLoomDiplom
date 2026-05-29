import { useEffect, useState } from "react";
import { getCountryNameByCode } from "../lib/countries";
import { getTopInterestTags } from "../lib/profileInterests";

function formatDateTime(value) {
  if (!value) return "N/A";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value);
  return date.toLocaleString();
}

export default function AdminUserDetailsCard({
  user,
  title = "User Details",
  showUserId = false,
}) {
  const [countryName, setCountryName] = useState("");

  useEffect(() => {
    let isMounted = true;

    const loadCountryName = async () => {
      const code = user?.location?.countryCode;
      if (!code) {
        if (isMounted) setCountryName("");
        return;
      }

      const name = await getCountryNameByCode(code);
      if (isMounted) setCountryName(name);
    };

    loadCountryName();
    return () => {
      isMounted = false;
    };
  }, [user?._id, user?.location?.countryCode]);

  const interestTags = getTopInterestTags(user?.profileInterests, 30);

  return (
    <div>
      <h3 className="text-lg font-semibold mt-4">{title}</h3>
      <img
        src={user?.image || "/avatar.png"}
        className="w-40 h-40 object-cover mb-4 mx-auto"
      />
      {showUserId && (
        <p>
          <strong>UserID:</strong> {user?._id}
        </p>
      )}
      <p>
        <strong>Name:</strong> {user?.name}
      </p>
      <p>
        <strong>Email:</strong> {user?.email}
      </p>
      <p>
        <strong>Age:</strong> {user?.age}
      </p>
      <p>
        <strong>Gender:</strong> {user?.gender}
      </p>
      <p>
        <strong>Location:</strong>{" "}
        {countryName || user?.location?.countryCode || "No location provided"}
      </p>
      <p>
        <strong>Bio:</strong> {user?.bio || "No bio provided"}
      </p>
      <p>
        <strong>Gender Preference:</strong> {user?.genderPreference}
      </p>
      <div>
        <strong>Interests and Hobby:</strong>{" "}
        {interestTags.length > 0 ? (
          <span>{interestTags.map((tag) => tag.replaceAll("_", " ")).join(", ")}</span>
        ) : (
          <span>No interests selected</span>
        )}
      </div>
      {"isVerified" in (user || {}) && (
        <p>
          <strong>Verified:</strong> {user?.isVerified ? "Yes" : "No"}
        </p>
      )}
      {"createdAt" in (user || {}) && (
        <p>
          <strong>Created At:</strong> {formatDateTime(user?.createdAt)}
        </p>
      )}
      {"updatedAt" in (user || {}) && (
        <p className="mb-4">
          <strong>Updated At:</strong> {formatDateTime(user?.updatedAt)}
        </p>
      )}
    </div>
  );
}
