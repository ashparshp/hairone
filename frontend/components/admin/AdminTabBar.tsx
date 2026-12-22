import React from "react";
import {
  Home,
  MessageSquare,
  Store,
  UserPlus,
  Wallet,
} from "lucide-react-native";
import { AppTabBar, type AppTabItem } from "../AppTabBar";
import { useAdminData } from "./AdminData";

const ADMIN_TABS: AppTabItem[] = [
  { id: "home", label: "Home", icon: Home, routeName: "index" },
  {
    id: "requests",
    label: "Requests",
    icon: UserPlus,
    routeName: "approvals",
  },
  { id: "shops", label: "Shops", icon: Store, routeName: "shops" },
  { id: "money", label: "Money", icon: Wallet, routeName: "finance" },
  {
    id: "support",
    label: "Support",
    icon: MessageSquare,
    routeName: "support",
  },
];

export function AdminTabBar({ state, navigation }: any) {
  const { counts } = useAdminData();
  const badges: Record<string, number> = counts;
  const tabs = ADMIN_TABS.map((tab) => ({ ...tab, badge: badges[tab.id] }));
  return <AppTabBar state={state} navigation={navigation} tabs={tabs} />;
}
