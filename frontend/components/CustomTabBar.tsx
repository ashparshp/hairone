import React from "react";
import { Home, CalendarDays, Heart, UserCircle, Briefcase } from "lucide-react-native";
import { AppTabBar, type AppTabItem } from "./AppTabBar";

export const CustomTabBar = ({ state, navigation, user }: any) => {
  let tabs: AppTabItem[] = [];

  if (user?.role === "owner") {
    tabs = [
      {
        id: "dashboard",
        label: "My Shop",
        icon: Briefcase,
        routeName: "dashboard",
      },
      {
        id: "profile",
        label: "Profile",
        icon: UserCircle,
        routeName: "profile",
      },
    ];
  } else {
    tabs = [
      { id: "home", label: "Home", icon: Home, routeName: "home" },
      {
        id: "appts",
        label: "Bookings",
        icon: CalendarDays,
        routeName: "bookings",
      },
      { id: "favs", label: "Saved", icon: Heart, routeName: "favorites" },
      {
        id: "profile",
        label: "Profile",
        icon: UserCircle,
        routeName: "profile",
      },
    ];
  }

  return <AppTabBar state={state} navigation={navigation} tabs={tabs} />;
};
