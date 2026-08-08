import React from "react";
import {
  Home,
  CheckSquare,
  ShoppingBag,
  MessageSquare,
  Menu,
} from "lucide-react-native";
import { AppTabBar, type AppTabItem } from "../AppTabBar";

const ADMIN_TABS: AppTabItem[] = [
  { id: "home", label: "Home", icon: Home, routeName: "index" },
  {
    id: "approvals",
    label: "Approvals",
    icon: CheckSquare,
    routeName: "approvals",
  },
  { id: "shops", label: "Shops", icon: ShoppingBag, routeName: "shops" },
  {
    id: "support",
    label: "Support",
    icon: MessageSquare,
    routeName: "support",
  },
  { id: "menu", label: "Menu", icon: Menu, routeName: "menu" },
];

export function AdminTabBar({ state, navigation }: any) {
  return (
    <AppTabBar state={state} navigation={navigation} tabs={ADMIN_TABS} />
  );
}
