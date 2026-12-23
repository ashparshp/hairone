import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  TextInput,
  Alert,
  ActivityIndicator,
  Modal,
  Platform,
  KeyboardAvoidingView,
} from "react-native";
import { useAuth } from "../../context/AuthContext";
import { useNotifications } from "../../context/NotificationsContext";
import { useFocusEffect, useRouter } from "expo-router";
import { useTheme } from "../../context/ThemeContext";
import { useToast } from "../../context/ToastContext";
import { FadeInView } from "../../components/AnimatedViews";
import { OwnerFormScroll } from "../../components/owner/OwnerUI";
import { UserAvatar } from "../../components/UserAvatar";
import {
  Bell,
  LogOut,
  User,
  Briefcase,
  ChevronRight,
  Edit2,
  Heart,
  Settings,
  HelpCircle,
  FileText,
  X,
  Clock,
  ShieldAlert,
  Mail,
  Moon,
  Sun,
  Camera,
  Trash2,
  Wallet,
} from "lucide-react-native";
import Constants from "expo-constants";
import api from "../../services/api";
import { getServerFeatures } from "../../services/features";
import * as ImagePicker from "expo-image-picker";
import { getErrorMessage } from "../../utils/adminDisplay";
import { getMyShopId } from "../../utils/shop";

const SHOP_TYPES = [
  { key: "male", label: "Men" },
  { key: "female", label: "Women" },
  { key: "unisex", label: "Everyone" },
];

export default function ProfileScreen() {
  const { user, logout, login, token, refreshUser } = useAuth();
  const router = useRouter();
  const { colors, theme, toggleTheme } = useTheme();
  const { showToast } = useToast();
  const { features, permission, refresh } = useNotifications();

  useEffect(() => refresh(), [refresh]);

  const [applying, setApplying] = useState(false);
  const [bizName, setBizName] = useState(user?.businessName || "");
  const [ownerName, setOwnerName] = useState(user?.name || "");
  const [bizAddress, setBizAddress] = useState("");
  const [bizType, setBizType] = useState("unisex");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDraftSyncing, setIsDraftSyncing] = useState(false);
  const [isDraftLoaded, setIsDraftLoaded] = useState(false);
  const [draftFailed, setDraftFailed] = useState(false);
  const [draftTry, setDraftTry] = useState(0);
  // The draft as the server has it, so only changes are sent.
  const savedDraft = useRef<Record<string, string>>({});
  // Once something is typed, loaded values no longer replace it.
  const formEdited = useRef(false);

  const [editModalVisible, setEditModalVisible] = useState(false);
  const [editName, setEditName] = useState(user?.name || "");
  const [editEmail, setEditEmail] = useState(user?.email || "");
  const [editGender, setEditGender] = useState(user?.gender || "male");
  const [avatar, setAvatar] = useState(user?.avatar || null);
  const [savingProfile, setSavingProfile] = useState(false);

  const [confirmLogout, setConfirmLogout] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteWord, setDeleteWord] = useState("");
  // Shown inside the open window: a toast would be hidden behind it.
  const [formError, setFormError] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [accountKept, setAccountKept] = useState(false);
  const logoutResetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // An approval or rejection made meanwhile shows up when the tab is opened.
  useFocusEffect(
    useCallback(() => {
      refreshUser();
    }, [refreshUser]),
  );

  useEffect(() => {
    if (formEdited.current) return;
    setOwnerName(user?.name || "");
    setBizName(user?.businessName || "");
  }, [user?.name, user?.businessName]);

  useEffect(() => {
    let isMounted = true;

    const fetchDraft = async () => {
      if (!user) return;
      if (user.role === "owner" && user.myShopId) {
        setIsDraftLoaded(true);
        return;
      }

      setDraftFailed(false);
      try {
        const res = await api.get("/admin/application-draft");
        if (!isMounted || !res.data) return;

        const draft = res.data.draft || {};
        const defaults = res.data.defaults || {};

        const loaded = {
          ownerName:
            draft.ownerName || defaults.ownerName || user.name || "",
          businessName:
            draft.businessName ||
            draft.shopName ||
            defaults.businessName ||
            user.businessName ||
            "",
          address: draft.address || "",
          shopType: draft.shopType || "unisex",
        };
        // A type nobody chose yet still has to be sent with the application.
        savedDraft.current = { ...loaded, shopType: draft.shopType || "" };
        if (!formEdited.current) {
          setOwnerName(loaded.ownerName);
          setBizName(loaded.businessName);
          setBizAddress(loaded.address);
          setBizType(loaded.shopType);
        }
        setIsDraftLoaded(true);
      } catch (e) {
        if (isMounted) setDraftFailed(true);
      }
    };

    fetchDraft();

    return () => {
      isMounted = false;
    };
  }, [user?._id, draftTry]);

  const getDraftChanges = () => {
    const form: Record<string, string> = {
      ownerName: ownerName.trim(),
      businessName: bizName.trim(),
      address: bizAddress.trim(),
      shopType: bizType,
    };
    return Object.fromEntries(
      Object.entries(form).filter(
        ([key, value]) => value !== savedDraft.current[key],
      ),
    );
  };

  const saveDraft = async (changes: Record<string, string>) => {
    await api.put("/admin/application-draft", {
      ...changes,
      ...(changes.businessName !== undefined && {
        shopName: changes.businessName,
      }),
    });
    savedDraft.current = { ...savedDraft.current, ...changes };
  };

  useEffect(() => {
    if (!isDraftLoaded) return;
    if (!applying) return;
    if (!user) return;
    if (user.role === "owner" && user.myShopId) return;

    if (isSubmitting || !formEdited.current) return;
    const changes = getDraftChanges();
    if (!Object.keys(changes).length) return;

    const timer = setTimeout(async () => {
      try {
        setIsDraftSyncing(true);
        await saveDraft(changes);
      } catch (e) {
        // Silent autosave failure; user can still submit explicitly.
      } finally {
        setIsDraftSyncing(false);
      }
    }, 700);

    return () => clearTimeout(timer);
  }, [
    ownerName,
    bizName,
    bizAddress,
    bizType,
    applying,
    isSubmitting,
    isDraftLoaded,
    user?._id,
    user?.role,
    user?.myShopId,
  ]);

  useEffect(() => {
    return () => {
      if (logoutResetTimer.current) clearTimeout(logoutResetTimer.current);
    };
  }, []);

  const askLogout = () => {
    setConfirmLogout(true);
    if (logoutResetTimer.current) clearTimeout(logoutResetTimer.current);
    logoutResetTimer.current = setTimeout(() => setConfirmLogout(false), 4000);
  };

  const cancelLogout = () => {
    setConfirmLogout(false);
    if (logoutResetTimer.current) clearTimeout(logoutResetTimer.current);
  };

  const handleLogout = () => {
    setConfirmLogout(false);
    logout();
  };

  const askDeleteAccount = () => {
    void getServerFeatures().then((f) => setAccountKept(f.keepsAccounts));
    setConfirmLogout(false);
    setDeleteWord("");
    setFormError("");
    setConfirmDelete(true);
  };

  const cancelDeleteAccount = () => {
    if (!deletingAccount) setConfirmDelete(false);
  };

  const canDelete = deleteWord.trim().toUpperCase() === "DELETE";

  const handleDeleteAccount = async () => {
    if (deletingAccount || !canDelete) return;
    setDeletingAccount(true);
    setFormError("");
    try {
      await api.delete("/auth/account");
      setConfirmDelete(false);
      logout();
    } catch (e: any) {
      setFormError(e?.response?.data?.message || "Could not delete account");
    } finally {
      setDeletingAccount(false);
    }
  };

  const handleApply = async () => {
    const cleanBusinessName = bizName.trim();
    const cleanOwnerName = ownerName.trim();

    if (!cleanBusinessName || !cleanOwnerName) {
      showToast("Please enter Shop Name and Your Name", "error");
      return;
    }
    if (!bizAddress.trim()) {
      showToast("Please enter the address of your shop", "error");
      return;
    }
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      // The address and type reach the review through the draft.
      const { address, shopType } = getDraftChanges();
      if (address !== undefined || shopType !== undefined) {
        await saveDraft({
          ...(address !== undefined && { address }),
          ...(shopType !== undefined && { shopType }),
        });
      }
      const res = await api.post("/admin/apply", {
        businessName: cleanBusinessName,
        ownerName: cleanOwnerName,
      });
      if (token) login(token, res.data);
      await refreshUser();
      showToast("Application Submitted!", "success");
      setApplying(false);
      formEdited.current = false;
    } catch (e) {
      showToast(getErrorMessage(e, "Application failed"), "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReapply = async () => {
    setIsSubmitting(true);
    try {
      const res = await api.post("/admin/reapply");
      if (token) login(token, res.data.user);
      showToast("Re-application Submitted!", "success");
    } catch (e) {
      showToast(getErrorMessage(e, "Re-application failed"), "error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const pickImage = async () => {
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.5,
    });

    if (!result.canceled) {
      setAvatar(result.assets[0].uri);
    }
  };

  const handleUpdateProfile = async () => {
    setSavingProfile(true);
    setFormError("");
    try {
      const formData = new FormData();
      formData.append("name", editName);
      formData.append("email", editEmail);
      formData.append("gender", editGender);

      const removePhoto = !avatar && !!user?.avatar;
      if (removePhoto) formData.append("removeAvatar", "true");

      if (avatar && avatar !== user?.avatar) {
        const filename = avatar.split("/").pop() || "avatar.jpg";
        const match = /\.(\w+)$/.exec(filename);
        const type = match ? `image/${match[1]}` : `image/jpeg`;
        // @ts-ignore
        formData.append("avatar", { uri: avatar, name: filename, type });
      }

      const res = await api.put("/auth/profile", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      });

      // The server leaves the avatar out when there is none.
      if (token) login(token, { ...user, avatar: undefined, ...res.data });
      setEditModalVisible(false);
      if (removePhoto && res.data.avatar) {
        showToast("Saved, but the photo could not be removed", "error");
      } else {
        showToast("Profile Updated", "success");
      }
    } catch (e: any) {
      console.log(e);
      setFormError(e?.response?.data?.message || "Failed to update profile");
    } finally {
      setSavingProfile(false);
    }
  };

  // Rejected without a shop yet: the details can be corrected first.
  const canCorrect =
    user?.applicationStatus === "rejected" && !getMyShopId(user);

  const edit = (set: (value: string) => void) => (value: string) => {
    formEdited.current = true;
    set(value);
  };

  const MenuItem = ({
    icon: Icon,
    label,
    subLabel,
    onPress,
    destructive = false,
  }: any) => (
    <TouchableOpacity
      style={[
        styles.menuItem,
        { backgroundColor: destructive ? "#ef4444" : colors.card },
      ]}
      onPress={onPress}
    >
      <View
        style={[
          styles.menuIconBox,
          destructive && { backgroundColor: "rgba(255, 255, 255, 0.2)" },
        ]}
      >
        <Icon size={20} color={destructive ? "white" : colors.tint} />
      </View>
      <View style={{ flex: 1 }}>
        <Text
          style={[
            styles.menuLabel,
            { color: destructive ? "white" : colors.text },
          ]}
        >
          {label}
        </Text>
        {subLabel && (
          <Text
            style={[
              styles.menuSubLabel,
              {
                color: destructive ? "rgba(255,255,255,0.8)" : colors.textMuted,
              },
            ]}
          >
            {subLabel}
          </Text>
        )}
      </View>
      <ChevronRight
        size={16}
        color={destructive ? "white" : colors.textMuted}
      />
    </TouchableOpacity>
  );

  const StatBox = ({
    label,
    value,
    onPress,
  }: {
    label: string;
    value: string | number;
    onPress?: () => void;
  }) => {
    const content = (
      <>
        <Text style={[styles.statValue, { color: colors.text }]}>{value}</Text>
        <Text style={[styles.statLabel, { color: colors.textMuted }]}>
          {label}
        </Text>
      </>
    );
    if (onPress) {
      return (
        <TouchableOpacity style={styles.statBox} onPress={onPress}>
          {content}
        </TouchableOpacity>
      );
    }
    return <View style={styles.statBox}>{content}</View>;
  };

  return (
    <OwnerFormScroll
      style={[styles.container, { backgroundColor: colors.background }]}
      contentContainerStyle={{ paddingBottom: 100 }}
    >
      {/* Header */}
      <View style={[styles.header, { backgroundColor: colors.card }]}>
        <View style={styles.avatarContainer}>
          <UserAvatar
            uri={user?.avatar}
            name={user?.name}
            size={88}
            borderWidth={4}
            borderColor={colors.background}
          />
          <TouchableOpacity
            style={[
              styles.editAvatarBtn,
              { backgroundColor: colors.buttonBackground, borderColor: colors.background },
            ]}
            onPress={() => {
              setAvatar(user?.avatar || null);
              setFormError("");
              setEditModalVisible(true);
            }}
            accessibilityRole="button"
            accessibilityLabel="Edit profile"
          >
            <Edit2 size={12} color={colors.buttonText} />
          </TouchableOpacity>
        </View>
        <Text style={[styles.name, { color: colors.text }]}>
          {user?.name || "Guest User"}
        </Text>
        {user?.email && (
          <Text style={[styles.email, { color: colors.textMuted }]}>
            {user?.email}
          </Text>
        )}
        <View
          style={[
            styles.roleBadge,
            user?.role === "admin"
              ? { backgroundColor: "#ef4444" }
              : user?.role === "owner"
                ? { backgroundColor: colors.tint }
                : { backgroundColor: theme === "dark" ? "#334155" : "#e2e8f0" },
          ]}
        >
          <Text
            style={[
              styles.roleText,
              { color: user?.role === "owner" ? "#0f172a" : colors.text },
            ]}
          >
            {user?.role?.toUpperCase()}
          </Text>
        </View>
      </View>

      {/* Stats */}
      <View style={styles.statsRow}>
        {user?.role === "user" && (
          <>
            <StatBox
              value={user?.favorites?.length || 0}
              label="Favorites"
              onPress={() => router.push("/(tabs)/favorites" as any)}
            />
            <View
              style={[styles.statDivider, { backgroundColor: colors.border }]}
            />
            <StatBox
              value={`₹${(user?.walletBalance || 0).toFixed(0)}`}
              label="Credit"
            />
            <View
              style={[styles.statDivider, { backgroundColor: colors.border }]}
            />
          </>
        )}
        <StatBox
          value={
            user?.gender
              ? user.gender.charAt(0).toUpperCase() + user.gender.slice(1)
              : "-"
          }
          label="Gender"
        />
      </View>

      <FadeInView>
        <View style={styles.section}>
          {/* Rejected or Suspended */}
          {(user?.applicationStatus === "rejected" ||
            user?.applicationStatus === "suspended") && (
            <View
              style={[
                styles.statusCard,
                { backgroundColor: colors.card, borderColor: "#ef4444" },
                canCorrect && applying && { marginBottom: 12 },
              ]}
            >
              <ShieldAlert size={24} color="#ef4444" />
              <View style={{ flex: 1 }}>
                <Text style={[styles.statusTitle, { color: colors.text }]}>
                  {user.applicationStatus === "rejected"
                    ? "Application Rejected"
                    : "Account Suspended"}
                </Text>
                <Text style={[styles.statusSub, { color: colors.textMuted }]}>
                  {(user.applicationStatus === "rejected"
                    ? user.applicationRejectionReason
                    : user.suspensionReason) ||
                    "Please contact support for more details."}
                </Text>
                {canCorrect && applying ? null : (
                  <TouchableOpacity
                    style={[
                      styles.saveBtn,
                      { backgroundColor: "#ef4444", marginTop: 12 },
                    ]}
                    onPress={() =>
                      canCorrect ? setApplying(true) : handleReapply()
                    }
                    disabled={isSubmitting}
                  >
                    {isSubmitting ? (
                      <ActivityIndicator color="white" />
                    ) : (
                      <Text style={{ color: "white", fontWeight: "bold" }}>
                        Re-Apply
                      </Text>
                    )}
                  </TouchableOpacity>
                )}
              </View>
            </View>
          )}

          {/* 1. New Application, or one corrected after a rejection */}
          {((user?.role === "user" && user?.applicationStatus === "none") ||
            (canCorrect && applying)) && (
            <View style={[styles.promoCard, { backgroundColor: colors.tint }]}>
              {!applying ? (
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 16,
                  }}
                >
                  <View style={styles.promoIcon}>
                    <Briefcase size={24} color="#0f172a" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.promoTitle}>Partner with HairOne</Text>
                    <Text style={styles.promoSub}>
                      List your shop & manage bookings.
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.applyBtn}
                    onPress={() => setApplying(true)}
                  >
                    <Text style={styles.applyBtnText}>Apply</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <View>
                  <Text style={styles.sectionTitleBlack}>
                    Partner Application
                  </Text>
                  {isDraftSyncing && (
                    <Text style={[styles.inputLabelDark, { marginTop: 0 }]}>
                      Saving draft...
                    </Text>
                  )}
                  {draftFailed && (
                    <TouchableOpacity
                      style={styles.draftRetry}
                      onPress={() => setDraftTry((n) => n + 1)}
                      accessibilityRole="button"
                    >
                      <Text style={styles.inputLabelDark}>
                        Your saved details did not load. Try again
                      </Text>
                    </TouchableOpacity>
                  )}
                  <Text style={styles.inputLabelDark}>Owner Name</Text>
                  <TextInput
                    style={styles.inputLight}
                    value={ownerName}
                    onChangeText={edit(setOwnerName)}
                    placeholder="Your Full Name"
                    placeholderTextColor="#64748b"
                    accessibilityLabel="Owner name"
                  />
                  <Text style={styles.inputLabelDark}>Shop Name</Text>
                  <TextInput
                    style={styles.inputLight}
                    value={bizName}
                    onChangeText={edit(setBizName)}
                    placeholder="Business Name"
                    placeholderTextColor="#64748b"
                    accessibilityLabel="Shop name"
                  />
                  <Text style={styles.inputLabelDark}>Shop Address</Text>
                  <TextInput
                    style={styles.inputLight}
                    value={bizAddress}
                    onChangeText={edit(setBizAddress)}
                    placeholder="Street, area and city"
                    placeholderTextColor="#64748b"
                    accessibilityLabel="Shop address"
                    maxLength={300}
                    multiline
                  />
                  <Text style={styles.inputLabelDark}>Shop For</Text>
                  <View style={styles.shopTypes}>
                    {SHOP_TYPES.map(({ key, label }) => (
                      <TouchableOpacity
                        key={key}
                        style={[
                          styles.shopType,
                          bizType === key && styles.shopTypeOn,
                        ]}
                        onPress={() => edit(setBizType)(key)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: bizType === key }}
                      >
                        <Text
                          style={{
                            color: bizType === key ? "white" : "#0f172a",
                            fontWeight: "600",
                            fontSize: 13,
                          }}
                        >
                          {label}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                  <View
                    style={{ flexDirection: "row", gap: 10, marginTop: 12 }}
                  >
                    <TouchableOpacity
                      style={[styles.actionBtn, { backgroundColor: "#cbd5e1" }]}
                      onPress={() => setApplying(false)}
                    >
                      <Text style={{ fontWeight: "bold" }}>Cancel</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={[
                        styles.actionBtn,
                        { backgroundColor: "#0f172a", flex: 1 },
                      ]}
                      onPress={handleApply}
                      disabled={isSubmitting}
                    >
                      {isSubmitting ? (
                        <ActivityIndicator color="white" />
                      ) : (
                        <Text style={{ color: "white", fontWeight: "bold" }}>
                          Submit Application
                        </Text>
                      )}
                    </TouchableOpacity>
                  </View>
                </View>
              )}
            </View>
          )}

          {/* 2. Pending Application */}
          {user?.applicationStatus === "pending" && (
            <View
              style={[
                styles.statusCard,
                { backgroundColor: colors.card, borderColor: "#f59e0b" },
              ]}
            >
              <Clock size={24} color="#f59e0b" />
              <View style={{ flex: 1 }}>
                <Text style={[styles.statusTitle, { color: colors.text }]}>
                  Application Pending
                </Text>
                <Text style={[styles.statusSub, { color: colors.textMuted }]}>
                  Our team is reviewing your details.
                </Text>
                {!!user?.businessName && (
                  <Text
                    style={[
                      styles.statusSub,
                      { color: colors.textMuted, marginTop: 4 },
                    ]}
                  >
                    Shop: {user.businessName}
                  </Text>
                )}
              </View>
            </View>
          )}

          {/* 3. Approved (Owner) */}
          {user?.role === "owner" && user?.applicationStatus === "approved" && (
            <View
              style={[
                styles.statusCard,
                { backgroundColor: colors.card, borderColor: "#10b981" },
              ]}
            >
              <Briefcase size={24} color="#10b981" />
              <View style={{ flex: 1 }}>
                <Text style={[styles.statusTitle, { color: colors.text }]}>
                  Partner Account Active
                </Text>
                <Text style={[styles.statusSub, { color: colors.textMuted }]}>
                  Manage your shop from the dashboard.
                </Text>
                {!!user?.businessName && (
                  <Text
                    style={[
                      styles.statusSub,
                      { color: colors.textMuted, marginTop: 4 },
                    ]}
                  >
                    Shop: {user.businessName}
                  </Text>
                )}
              </View>
            </View>
          )}
        </View>
      </FadeInView>

      {/* Menu */}
      <View style={styles.menuContainer}>
        <Text style={[styles.sectionHeader, { color: colors.textMuted }]}>
          Account Settings
        </Text>
        <MenuItem
          icon={Edit2}
          label="Edit Profile"
          subLabel="Update details"
          onPress={() => {
            setEditName(user?.name || "");
            setEditEmail(user?.email || "");
            setEditGender(user?.gender || "male");
            setAvatar(user?.avatar || null);
            setFormError("");
            setEditModalVisible(true);
          }}
        />

        {user?.role === "user" && (
          <MenuItem
            icon={Wallet}
            label="Account Credit"
            subLabel={`₹${(user?.walletBalance || 0).toFixed(2)} available`}
            onPress={() => router.push("/wallet" as any)}
          />
        )}

        {user?.role === "user" && (
          <MenuItem
            icon={Heart}
            label="My Favorites"
            subLabel={`${user?.favorites?.length || 0} saved shops`}
            onPress={() => router.push("/(tabs)/favorites" as any)}
          />
        )}

        {features?.notifications && user?.role !== "admin" ? (
          <MenuItem
            icon={Bell}
            label="Notifications"
            subLabel={
              permission === "on"
                ? "On"
                : permission === "unavailable"
                  ? "News about bookings"
                  : "Off on this phone"
            }
            onPress={() => router.push("/notifications" as any)}
          />
        ) : null}

        <MenuItem
          icon={theme === "dark" ? Moon : Sun}
          label="App Theme"
          subLabel={theme === "dark" ? "Dark Mode" : "Light Mode"}
          onPress={toggleTheme}
        />

        <Text
          style={[
            styles.sectionHeader,
            { color: colors.textMuted, marginTop: 24 },
          ]}
        >
          Support
        </Text>
        <MenuItem
          icon={HelpCircle}
          label="Help & Support"
          onPress={() => router.push("/support")}
        />
        <MenuItem
          icon={Trash2}
          label="Delete account"
          destructive
          onPress={askDeleteAccount}
        />
        {confirmLogout ? (
          <View style={styles.logoutConfirmRow}>
            <TouchableOpacity
              style={[
                styles.logoutConfirmBtn,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  borderWidth: 1,
                },
              ]}
              onPress={cancelLogout}
              activeOpacity={0.85}
            >
              <Text style={{ color: colors.text, fontWeight: "700" }}>
                Cancel
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.logoutConfirmBtn,
                { backgroundColor: colors.statusDanger },
              ]}
              onPress={handleLogout}
              activeOpacity={0.85}
            >
              <LogOut size={18} color={colors.actionOnDanger} />
              <Text
                style={{ color: colors.actionOnDanger, fontWeight: "700" }}
              >
                Confirm
              </Text>
            </TouchableOpacity>
          </View>
        ) : (
          <MenuItem icon={LogOut} label="Log Out" destructive onPress={askLogout} />
        )}
      </View>
      <Text style={[styles.versionText, { color: colors.textMuted }]}>
        Version {Constants.expoConfig?.version ?? "—"}
      </Text>

      {/* Typing the word makes a stray double tap harmless */}
      <Modal
        visible={confirmDelete}
        transparent
        animationType="fade"
        onRequestClose={cancelDeleteAccount}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === "ios" ? "padding" : undefined}
          style={styles.modalOverlay}
        >
          <View style={[styles.modalContent, { backgroundColor: colors.card }]}>
            <Text style={[styles.modalTitle, { color: colors.text }]}>
              Delete your account?
            </Text>
            <Text style={[styles.deleteText, { color: colors.textMuted }]}>
              {accountKept
                ? "Upcoming bookings are cancelled and you are logged out. Your details are kept. Logging in again with the same number opens the account again."
                : `This is permanent. Upcoming bookings are cancelled${
                    user?.walletBalance
                      ? ` and your ₹${user.walletBalance.toFixed(2)} account credit is lost`
                      : ""
                  }.`}
              {user?.role === "owner"
                ? accountKept
                  ? " Your salon closes, and unpaid commission is still owed."
                  : " You will no longer be able to manage your salon."
                : ""}
            </Text>
            <TextInput
              style={[
                styles.deleteInput,
                { color: colors.text, borderColor: colors.border },
              ]}
              value={deleteWord}
              onChangeText={setDeleteWord}
              placeholder="Type DELETE to confirm"
              placeholderTextColor={colors.textMuted}
              autoCapitalize="characters"
              autoCorrect={false}
              editable={!deletingAccount}
            />
            {formError ? (
              <Text style={[styles.formError, { color: colors.statusDanger }]}>
                {formError}
              </Text>
            ) : null}
            <View style={styles.logoutConfirmRow}>
              <TouchableOpacity
                style={[
                  styles.logoutConfirmBtn,
                  {
                    backgroundColor: colors.card,
                    borderColor: colors.border,
                    borderWidth: 1,
                  },
                ]}
                onPress={cancelDeleteAccount}
                disabled={deletingAccount}
              >
                <Text style={{ color: colors.text, fontWeight: "700" }}>
                  Keep account
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.logoutConfirmBtn,
                  {
                    backgroundColor: colors.statusDanger,
                    opacity: canDelete ? 1 : 0.4,
                  },
                ]}
                onPress={handleDeleteAccount}
                disabled={deletingAccount || !canDelete}
              >
                {deletingAccount ? (
                  <ActivityIndicator color={colors.actionOnDanger} />
                ) : (
                  <Text
                    style={{ color: colors.actionOnDanger, fontWeight: "700" }}
                  >
                    Delete
                  </Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      {/* Edit Profile Modal */}
      <Modal
        visible={editModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setEditModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <FadeInView
            style={{ ...styles.modalContent, backgroundColor: colors.card }}
          >
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, { color: colors.text }]}>
                Update Profile
              </Text>
              <TouchableOpacity
                onPress={() => setEditModalVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Close"
                style={[
                  styles.closeBtn,
                  { backgroundColor: theme === "dark" ? "#334155" : "#e2e8f0" },
                ]}
              >
                <X size={20} color={colors.text} />
              </TouchableOpacity>
            </View>

            {/* Image Picker in Modal */}
            <View style={{ alignItems: "center", marginBottom: 20 }}>
              <TouchableOpacity onPress={pickImage} style={styles.avatarPicker}>
                <UserAvatar
                  uri={avatar}
                  name={editName || user?.name}
                  size={100}
                  borderWidth={1}
                  borderColor={colors.border}
                />
                <View style={styles.camIcon}>
                  <Camera size={14} color="white" />
                </View>
              </TouchableOpacity>
              {avatar && (
                <TouchableOpacity
                  onPress={() => setAvatar(null)}
                  style={{ marginTop: 8 }}
                >
                  <Text style={{ color: "#ef4444", fontSize: 12 }}>
                    Remove Image
                  </Text>
                </TouchableOpacity>
              )}
            </View>

            <View style={styles.modalBody}>
              <Text style={[styles.label, { color: colors.textMuted }]}>
                Full Name
              </Text>
              <View
                style={[
                  styles.inputContainer,
                  {
                    backgroundColor: theme === "dark" ? "#0f172a" : "#f8fafc",
                    borderColor: colors.border,
                  },
                ]}
              >
                <User
                  size={20}
                  color={colors.textMuted}
                  style={{ marginLeft: 12 }}
                />
                <TextInput
                  style={[styles.modalInput, { color: colors.text }]}
                  value={editName}
                  onChangeText={setEditName}
                  placeholder="Your Name"
                  placeholderTextColor={colors.textMuted}
                />
              </View>

              <Text style={[styles.label, { color: colors.textMuted }]}>
                Email
              </Text>
              <View
                style={[
                  styles.inputContainer,
                  {
                    backgroundColor: theme === "dark" ? "#0f172a" : "#f8fafc",
                    borderColor: colors.border,
                  },
                ]}
              >
                <Mail
                  size={20}
                  color={colors.textMuted}
                  style={{ marginLeft: 12 }}
                />
                <TextInput
                  style={[styles.modalInput, { color: colors.text }]}
                  value={editEmail}
                  onChangeText={setEditEmail}
                  placeholder="john@example.com"
                  placeholderTextColor={colors.textMuted}
                  keyboardType="email-address"
                />
              </View>

              <Text style={[styles.label, { color: colors.textMuted }]}>
                Gender
              </Text>
              <View style={styles.genderRow}>
                {["male", "female", "other"].map((g) => (
                  <TouchableOpacity
                    key={g}
                    style={[
                      styles.genderChip,
                      {
                        backgroundColor:
                          editGender === g ? colors.tint : "transparent",
                        borderColor:
                          editGender === g ? colors.tint : colors.border,
                      },
                    ]}
                    onPress={() => setEditGender(g)}
                  >
                    <Text
                      style={{
                        color: editGender === g ? "#0f172a" : colors.text,
                        fontWeight: "bold",
                        textTransform: "capitalize",
                      }}
                    >
                      {g}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {formError ? (
                <Text style={[styles.formError, { color: colors.statusDanger }]}>
                  {formError}
                </Text>
              ) : null}
              <TouchableOpacity
                style={[styles.saveBtn, { backgroundColor: colors.buttonBackground }]}
                onPress={handleUpdateProfile}
                disabled={savingProfile}
              >
                {savingProfile ? (
                  <ActivityIndicator color={colors.buttonText} />
                ) : (
                  <Text style={[styles.saveBtnText, { color: colors.buttonText }]}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </View>
          </FadeInView>
        </View>
      </Modal>

    </OwnerFormScroll>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  centerLoading: { flex: 1, justifyContent: "center", alignItems: "center" },
  header: {
    alignItems: "center",
    paddingTop: 60,
    paddingBottom: 20,
    borderBottomLeftRadius: 24,
    borderBottomRightRadius: 24,
  },
  avatarContainer: { position: "relative", marginBottom: 12 },
  editAvatarBtn: {
    position: "absolute",
    bottom: 0,
    right: 0,
    padding: 6,
    borderRadius: 20,
    borderWidth: 2,
  },
  name: { fontSize: 22, fontWeight: "bold", marginBottom: 2 },
  email: { fontSize: 14, marginBottom: 12 },
  roleBadge: { paddingHorizontal: 12, paddingVertical: 4, borderRadius: 12 },
  roleText: {
    fontWeight: "bold",
    fontSize: 10,
    letterSpacing: 1,
    textTransform: "uppercase",
  },
  statsRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    marginVertical: 24,
    paddingHorizontal: 20,
  },
  statBox: { alignItems: "center", flex: 1 },
  statValue: { fontSize: 18, fontWeight: "bold" },
  statLabel: { fontSize: 12, marginTop: 2 },
  statDivider: { width: 1, height: 24 },
  section: { paddingHorizontal: 20, marginBottom: 24 },
  promoCard: { padding: 16, borderRadius: 16, marginBottom: 8 },
  promoIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "rgba(255,255,255,0.3)",
    alignItems: "center",
    justifyContent: "center",
  },
  promoTitle: { color: "#0f172a", fontWeight: "bold", fontSize: 16 },
  promoSub: { color: "#0f172a", opacity: 0.8, fontSize: 12 },
  applyBtn: {
    backgroundColor: "#0f172a",
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  applyBtnText: { color: "white", fontWeight: "bold", fontSize: 12 },
  sectionTitleBlack: {
    fontSize: 18,
    fontWeight: "bold",
    color: "#0f172a",
    marginBottom: 10,
  },
  inputLabelDark: {
    fontSize: 12,
    fontWeight: "bold",
    color: "#0f172a",
    marginBottom: 4,
    marginTop: 8,
  },
  inputLight: {
    backgroundColor: "white",
    borderRadius: 8,
    padding: 10,
    color: "#0f172a",
  },
  draftRetry: { minHeight: 44, justifyContent: "center" },
  shopTypes: { flexDirection: "row", gap: 8 },
  shopType: {
    flex: 1,
    minHeight: 44,
    borderRadius: 8,
    backgroundColor: "white",
    alignItems: "center",
    justifyContent: "center",
  },
  shopTypeOn: { backgroundColor: "#0f172a" },
  actionBtn: {
    padding: 12,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  menuContainer: { paddingHorizontal: 20 },
  sectionHeader: {
    fontSize: 12,
    fontWeight: "bold",
    textTransform: "uppercase",
    marginBottom: 8,
    marginLeft: 8,
  },
  menuItem: {
    flexDirection: "row",
    alignItems: "center",
    padding: 16,
    borderRadius: 16,
    marginBottom: 10,
    gap: 12,
  },
  menuIconBox: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "rgba(255,255,255,0.05)",
    alignItems: "center",
    justifyContent: "center",
  },
  menuLabel: { fontSize: 16, fontWeight: "500" },
  menuSubLabel: { fontSize: 12 },
  versionText: {
    textAlign: "center",
    fontSize: 12,
    marginTop: 20,
    marginBottom: 40,
  },

  // Modals
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.8)",
    justifyContent: "center",
    padding: 20,
  },
  modalContent: {
    padding: 24,
    borderRadius: 24,
    paddingBottom: 40,
    width: "100%",
  },
  modalHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 24,
  },
  modalTitle: { fontSize: 20, fontWeight: "bold" },
  closeBtn: { padding: 8, borderRadius: 20 },
  modalBody: { gap: 16 },
  label: { fontSize: 12, fontWeight: "bold", marginBottom: 6 },
  inputContainer: {
    flexDirection: "row",
    alignItems: "center",
    borderRadius: 12,
    borderWidth: 1,
    height: 50,
  },
  modalInput: { flex: 1, paddingHorizontal: 12, fontSize: 16, height: "100%" },
  genderRow: { flexDirection: "row", gap: 10 },
  genderChip: {
    flex: 1,
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: "center",
  },
  saveBtn: {
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
    marginTop: 10,
  },
  saveBtnText: { fontWeight: "bold", fontSize: 16 },
  statusCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 16,
    borderRadius: 16,
    borderWidth: 1,
  },
  statusTitle: { fontWeight: "bold", fontSize: 16 },
  statusSub: { fontSize: 12 },

  // Avatar Picker
  avatarPicker: {
    position: "relative",
  },
  camIcon: {
    position: "absolute",
    bottom: 0,
    right: 0,
    backgroundColor: "#0f172a",
    padding: 6,
    borderRadius: 15,
  },

  deleteText: {
    lineHeight: 20,
    marginTop: 10,
    marginBottom: 16,
  },
  formError: {
    marginBottom: 12,
    fontWeight: "600",
  },
  deleteInput: {
    borderWidth: 1,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
  },
  logoutConfirmRow: {
    flexDirection: "row",
    gap: 10,
    marginTop: 8,
  },
  logoutConfirmBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    paddingVertical: 16,
    borderRadius: 16,
  },
});
