import HeaderTitle from "@/components/HeaderTitle";
import { Skeleton } from "@/components/ui/skeleton";
import GroupList from "./components/GroupList";
import GroupsToolbar from "./components/GroupsToolbar";
import { useGroups } from "./hooks/useGroups";

export default function GroupsScreen() {
  const g = useGroups();

  return (
    <div>
      <div className="mb-8 flex items-center justify-between">
        <HeaderTitle title={"Danh sách nhóm Facebook"} />
        <span className="text-sm text-muted-foreground">
          {g.groups.length} nhóm
        </span>
      </div>

      <GroupsToolbar
        accounts={g.accounts}
        accountId={g.accountId}
        onAccountChange={g.setAccountId}
        search={g.search}
        onSearchChange={g.setSearch}
        syncing={g.syncing}
        onSync={() => void g.sync()}
      />

      {g.loading ? (
        <Skeleton className="h-40 w-full" />
      ) : (
        <GroupList
          groups={g.groups}
          onOpen={g.openGroup}
          onDelete={g.remove}
        />
      )}
    </div>
  );
}
