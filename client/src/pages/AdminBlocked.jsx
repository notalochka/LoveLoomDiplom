import { HeaderAdmin } from "../components/HeaderAdmin";
import { SidebarAdmin } from "../components/SidebarAdmin";
import AdminUserDetailsCard from "../components/AdminUserDetailsCard";
import { useBlockedListStore } from "../store/useBlockedListStore";
import { useEffect } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { Loader } from "lucide-react";

const AdminBlocked = () => {
  const { blockedUser, getBlockedUser, isLoadingUser, unblockUser } =
    useBlockedListStore();
  const { id } = useParams();
  const navigate = useNavigate();
  useEffect(() => {
    getBlockedUser(id);
  }, [getBlockedUser, id]);

  const handleUnblock = () => {
    unblockUser(id);
    navigate("/admin/dashboard");
  };

  return (
    <div className="flex flex-col lg:flex-row min-h-screen bg-gradient-to-br from-purple-200 to-purple-100 overflow-hidden">
      <SidebarAdmin />
      <div className="flex-grow flex flex-col overflow-hidden">
        <HeaderAdmin />
        <main className="flex-grow flex flex-col gap-10 justify-start items-center p-4 mt-4 relative overflow-hidden">
          {isLoadingUser || !blockedUser ? (
            <LoadingState />
          ) : (
            <div>
              <AdminUserDetailsCard user={blockedUser} title="User Details" />
              <button
                onClick={handleUnblock}
                className="w-full bg-orange-500 text-white py-2 px-4 rounded-lg hover:bg-orange-700 transition-colors"
              >
                Unblock User
              </button>
            </div>
          )}
        </main>
      </div>
    </div>
  );
};

export default AdminBlocked;

const LoadingState = () => (
  <div className="flex flex-col items-center justify-center h-full text-center">
    <Loader className="text-blue-500 mb-4 animate-spin" size={48} />
    <h3 className="text-xl font-semibold text-gray-700 mb-2">
      Loading Blocked User
    </h3>
  </div>
);
