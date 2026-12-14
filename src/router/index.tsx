import { DEFAULT_ROUTE } from "@/components/layout/nav-items";
import AppLayout from "@/layouts/AppLayout";
import { lazy } from "react";
import { HashRouter, Navigate, Route, Routes } from "react-router-dom";

const DashboardScreen = lazy(() => import("@/screens/dashboard/DashboardScreen"));
const AccountsScreen = lazy(() => import("@/screens/accounts/AccountsScreen"));
const GroupsScreen = lazy(() => import("@/screens/groups/GroupsScreen"));
const CampaignsScreen = lazy(() => import("@/screens/campaigns/CampaignsScreen"));
const CommentCampaignsScreen = lazy(() => import("@/screens/comment-campaigns/CommentCampaignsScreen"));
const PostsScreen = lazy(() => import("@/screens/posts/PostsScreen"));
const ContentScreen = lazy(() => import("@/screens/content/ContentScreen"));
const ScheduleScreen = lazy(() => import("@/screens/schedule/ScheduleScreen"));
const LogsScreen = lazy(() => import("@/screens/logs/LogsScreen"));

export default function AppRouter() {
  return (
    <HashRouter>
      <Routes>
        <Route element={<AppLayout />}>
          <Route path="/dashboard" element={<DashboardScreen />} />
          <Route path="/accounts" element={<AccountsScreen />} />
          <Route path="/groups" element={<GroupsScreen />} />
          <Route path="/campaigns" element={<CampaignsScreen />} />
          <Route path="/comment-campaigns" element={<CommentCampaignsScreen />} />
          <Route path="/posts" element={<PostsScreen />} />
          <Route path="/content" element={<ContentScreen />} />
          <Route path="/schedule" element={<ScheduleScreen />} />
          <Route path="/logs" element={<LogsScreen />} />
          <Route path="*" element={<Navigate to={DEFAULT_ROUTE} replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
