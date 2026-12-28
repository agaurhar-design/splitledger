"use client";

import { useEffect, useMemo, useState } from "react";
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from "firebase/firestore";
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from "firebase/auth";
import {
  Activity,
  ArrowLeftRight,
  ChevronDown,
  ChevronUp,
  Download,
  Home,
  LogOut,
  MessageSquare,
  Pencil,
  Plus,
  Search,
  Settings,
  Trash2,
  UserPlus,
  Users,
  Wallet,
} from "lucide-react";
import { AuthGate } from "@/components/AuthGate";
import { ExpenseModal } from "@/components/ExpenseModal";
import { GroupModal } from "@/components/GroupModal";
import { CategoryIcon, getInitials } from "@/components/icons";
import { SettleModal } from "@/components/SettleModal";
import {
  createGoogleProvider,
  getFirebaseAuth,
  getFirebaseDb,
  isFirebaseConfigured,
} from "@/lib/firebase";
import {
  exportLedgerCsv,
  formatDateHeader,
  formatDateShort,
  formatMoney,
} from "@/lib/format";
import {
  calculateDirectTransfers,
  getUserNetByCurrency,
  simplifyDebts,
} from "@/lib/ledger";
import {
  createSeedData,
  loadLocalSnapshot,
  makeId,
  saveLocalSnapshot,
} from "@/lib/local-store";
import type {
  CurrencyCode,
  Expense,
  ExpenseComment,
  Group,
  GroupType,
  MemberProfile,
  Settlement,
  Transfer,
  UserProfile,
} from "@/lib/types";

type NavView = "overview" | "groups" | "friends" | "activity" | "settings";

const LOCAL_DEMO_USER: UserProfile = {
  uid: "demo-me",
  name: "Aarav Sharma",
  email: "aarav@example.com",
  defaultCurrency: "INR",
  createdAt: new Date().toISOString(),
};

export function SplitLedgerApp() {
  const [authReady, setAuthReady] = useState(false);
  const [mode, setMode] = useState<"auth" | "firebase" | "local">("auth");
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);

  const [groups, setGroups] = useState<Group[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [settlements, setSettlements] = useState<Settlement[]>([]);
  const [comments, setComments] = useState<ExpenseComment[]>([]);

  const [view, setView] = useState<NavView>("overview");
  const [selectedGroupId, setSelectedGroupId] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedExpenseId, setExpandedExpenseId] = useState<string | null>(null);
  const [commentDraft, setCommentDraft] = useState("");
  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberEmail, setNewMemberEmail] = useState("");
  const [showAddMember, setShowAddMember] = useState(false);

  const [expenseModalOpen, setExpenseModalOpen] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [settleModalOpen, setSettleModalOpen] = useState(false);
  const [settleTransfer, setSettleTransfer] = useState<Transfer | null>(null);
  const [groupModalOpen, setGroupModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const notify = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 2800);
  };

  // Observe Firebase Auth state when configured
  useEffect(() => {
    if (!isFirebaseConfigured) {
      setAuthReady(true);
      return;
    }
    const auth = getFirebaseAuth();
    if (!auth) {
      setAuthReady(true);
      return;
    }
    const unsub = onAuthStateChanged(auth, async (fbUser) => {
      if (fbUser) {
        const profile: UserProfile = {
          uid: fbUser.uid,
          name: fbUser.displayName ?? fbUser.email?.split("@")[0] ?? "User",
          email: fbUser.email ?? "",
          photoURL: fbUser.photoURL ?? null,
          defaultCurrency: "INR",
          createdAt: new Date().toISOString(),
        };
        setUser(profile);
        setMode("firebase");
        const db = getFirebaseDb();
        if (db) {
          try {
            await setDoc(
              doc(db, "users", fbUser.uid),
              {
                uid: profile.uid,
                displayName: profile.name,
                email: profile.email,
                photoURL: profile.photoURL,
                defaultCurrency: profile.defaultCurrency,
                createdAt: profile.createdAt,
              },
              { merge: true },
            );
          } catch {
            // Non-blocking if rules aren't deployed yet
          }
        }
      } else {
        setUser(null);
        setMode("auth");
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, []);

  // Live Firestore subscriptions when signed into Firebase
  useEffect(() => {
    if (mode !== "firebase" || !user) return;
    const db = getFirebaseDb();
    if (!db) return;

    const qGroups = query(
      collection(db, "groups"),
      where("memberIds", "array-contains", user.uid),
    );
    const unsubGroups = onSnapshot(qGroups, (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Group, "id">) }));
      list.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      setGroups(list);
      setSelectedGroupId((prev) =>
        prev && list.some((g) => g.id === prev) ? prev : list[0]?.id ?? null,
      );
    });
    return () => unsubGroups();
  }, [mode, user]);

  useEffect(() => {
    if (mode !== "firebase" || !user || groups.length === 0) {
      if (mode === "firebase" && groups.length === 0) {
        setExpenses([]);
        setSettlements([]);
        setComments([]);
      }
      return;
    }
    const db = getFirebaseDb();
    if (!db) return;

    const groupIds = groups.slice(0, 30).map((g) => g.id);
    const unsubExp = onSnapshot(
      query(collection(db, "expenses"), where("groupId", "in", groupIds)),
      (snap) => {
        const list = snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Expense, "id">) }));
        list.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
        setExpenses(list);
      },
    );
    const unsubSet = onSnapshot(
      query(collection(db, "settlements"), where("groupId", "in", groupIds)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<Settlement, "id">),
        }));
        list.sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt));
        setSettlements(list);
      },
    );
    const unsubCmt = onSnapshot(
      query(collection(db, "comments"), where("groupId", "in", groupIds)),
      (snap) => {
        const list = snap.docs.map((d) => ({
          id: d.id,
          ...(d.data() as Omit<ExpenseComment, "id">),
        }));
        list.sort((a, b) => a.createdAt.localeCompare(b.createdAt));
        setComments(list);
      },
    );
    return () => {
      unsubExp();
      unsubSet();
      unsubCmt();
    };
  }, [mode, user, groups]);

  // Persist local workspace changes
  useEffect(() => {
    if (mode !== "local") return;
    saveLocalSnapshot({ groups, expenses, settlements, comments });
  }, [mode, groups, expenses, settlements, comments]);

  // Keyboard shortcut: 'n' opens Add Expense
  useEffect(() => {
    if (mode === "auth") return;
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inField =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;
      if (inField || expenseModalOpen || settleModalOpen || groupModalOpen) return;
      if (e.key === "n" || e.key === "N") {
        if (groups.length > 0) {
          e.preventDefault();
          setEditingExpense(null);
          setExpenseModalOpen(true);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mode, groups.length, expenseModalOpen, settleModalOpen, groupModalOpen]);

  const handleGoogleSignIn = async () => {
    const auth = getFirebaseAuth();
    if (!auth) return;
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, createGoogleProvider());
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Google Sign-In failed.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleEmailAuth = async (
    authMode: "signin" | "signup",
    email: string,
    password: string,
    name: string,
  ) => {
    const auth = getFirebaseAuth();
    if (!auth) return;
    setAuthError(null);
    setAuthBusy(true);
    try {
      if (authMode === "signup") {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        if (name) {
          await updateProfile(cred.user, { displayName: name });
        }
      } else {
        await signInWithEmailAndPassword(auth, email, password);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setAuthBusy(false);
    }
  };

  const handleContinueLocal = () => {
    const snapshot = loadLocalSnapshot(LOCAL_DEMO_USER);
    setUser(LOCAL_DEMO_USER);
    setGroups(snapshot.groups);
    setExpenses(snapshot.expenses);
    setSettlements(snapshot.settlements);
    setComments(snapshot.comments);
    setSelectedGroupId(snapshot.groups[0]?.id ?? null);
    setMode("local");
  };

  const handleResetDemo = () => {
    if (!user || mode !== "local") return;
    const seed = createSeedData(user);
    setGroups(seed.groups);
    setExpenses(seed.expenses);
    setSettlements(seed.settlements);
    setComments(seed.comments);
    setSelectedGroupId(seed.groups[0]?.id ?? null);
    notify("Sample ledger restored");
  };

  const handleSignOut = async () => {
    if (mode === "firebase") {
      const auth = getFirebaseAuth();
      if (auth) await signOut(auth);
    }
    setUser(null);
    setMode("auth");
  };

  // Active group & lookup maps
  const activeGroup = useMemo(
    () => groups.find((g) => g.id === selectedGroupId) ?? groups[0] ?? null,
    [groups, selectedGroupId],
  );

  const membersById = useMemo(() => {
    const map = new Map<string, MemberProfile>();
    for (const g of groups) {
      for (const m of g.members) {
        map.set(m.uid, m);
      }
    }
    if (user) {
      map.set(user.uid, { uid: user.uid, name: "You", email: user.email });
    }
    return map;
  }, [groups, user]);

  const labelFor = (uid: string) => {
    if (user && uid === user.uid) return "You";
    return membersById.get(uid)?.name ?? uid;
  };

  // Overall balances across all groups (strictly grouped by currency)
  const overallNetByCurrency = useMemo(() => {
    if (!user) return new Map<CurrencyCode, number>();
    return getUserNetByCurrency(user.uid, expenses, settlements);
  }, [user, expenses, settlements]);

  const groupExpenses = useMemo(
    () =>
      activeGroup
        ? expenses
            .filter((e) => e.groupId === activeGroup.id)
            .filter((e) =>
              searchQuery.trim()
                ? e.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
                  e.category.toLowerCase().includes(searchQuery.toLowerCase())
                : true,
            )
            .sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
        : [],
    [activeGroup, expenses, searchQuery],
  );

  const groupSettlements = useMemo(
    () =>
      activeGroup ? settlements.filter((s) => s.groupId === activeGroup.id) : [],
    [activeGroup, settlements],
  );

  const groupDirectTransfers = useMemo(
    () =>
      activeGroup
        ? calculateDirectTransfers(
            expenses.filter((e) => e.groupId === activeGroup.id),
            groupSettlements,
          )
        : [],
    [activeGroup, expenses, groupSettlements],
  );

  const groupSimplifiedTransfers = useMemo(
    () =>
      activeGroup
        ? simplifyDebts(
            expenses.filter((e) => e.groupId === activeGroup.id),
            groupSettlements,
          )
        : [],
    [activeGroup, expenses, groupSettlements],
  );

  const shownTransfers = activeGroup?.simplifyDebts
    ? groupSimplifiedTransfers
    : groupDirectTransfers;

  // Friend-level aggregated net balances
  const friendBalances = useMemo(() => {
    if (!user) return [];
    const list: Array<{ uid: string; name: string; email: string; currency: CurrencyCode; netCents: number }> = [];
    const transfers = simplifyDebts(expenses, settlements);
    for (const t of transfers) {
      if (t.fromUid === user.uid) {
        const m = membersById.get(t.toUid);
        list.push({
          uid: t.toUid,
          name: m?.name ?? t.toUid,
          email: m?.email ?? "",
          currency: t.currency,
          netCents: -t.amountCents,
        });
      } else if (t.toUid === user.uid) {
        const m = membersById.get(t.fromUid);
        list.push({
          uid: t.fromUid,
          name: m?.name ?? t.fromUid,
          email: m?.email ?? "",
          currency: t.currency,
          netCents: t.amountCents,
        });
      }
    }
    return list;
  }, [user, expenses, settlements, membersById]);

  // CRUD Handlers
  const handleCreateGroup = async (data: {
    name: string;
    type: GroupType;
    currency: CurrencyCode;
    simplifyDebts: boolean;
    extraMembers: Array<Pick<MemberProfile, "name" | "email">>;
  }) => {
    if (!user) return;
    const now = new Date().toISOString();
    const members: MemberProfile[] = [
      { uid: user.uid, name: user.name, email: user.email },
      ...data.extraMembers.map((m) => ({
        uid: makeId("mem"),
        name: m.name,
        email: m.email || `${m.name.toLowerCase().replace(/\s+/g, ".")}@local.group`,
      })),
    ];
    const payload = {
      name: data.name,
      type: data.type,
      currency: data.currency,
      simplifyDebts: data.simplifyDebts,
      memberIds: members.map((m) => m.uid),
      members,
      createdBy: user.uid,
      createdAt: now,
      updatedAt: now,
    };

    if (mode === "firebase") {
      const db = getFirebaseDb();
      if (!db) return;
      const ref = await addDoc(collection(db, "groups"), payload);
      setSelectedGroupId(ref.id);
    } else {
      const created: Group = { id: makeId("grp"), ...payload };
      setGroups((prev) => [created, ...prev]);
      setSelectedGroupId(created.id);
    }
    setView("groups");
    notify(`Created "${data.name}"`);
  };

  const handleToggleSimplify = async (group: Group) => {
    const next = !group.simplifyDebts;
    const updatedAt = new Date().toISOString();
    if (mode === "firebase") {
      const db = getFirebaseDb();
      if (db) await updateDoc(doc(db, "groups", group.id), { simplifyDebts: next, updatedAt });
    } else {
      setGroups((prev) =>
        prev.map((g) => (g.id === group.id ? { ...g, simplifyDebts: next, updatedAt } : g)),
      );
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup || !newMemberName.trim()) return;
    const newMember: MemberProfile = {
      uid: makeId("mem"),
      name: newMemberName.trim(),
      email:
        newMemberEmail.trim() ||
        `${newMemberName.trim().toLowerCase().replace(/\s+/g, ".")}@local.group`,
    };
    const nextMembers = [...activeGroup.members, newMember];
    const nextIds = [...activeGroup.memberIds, newMember.uid];
    const updatedAt = new Date().toISOString();

    if (mode === "firebase") {
      const db = getFirebaseDb();
      if (db) {
        await updateDoc(doc(db, "groups", activeGroup.id), {
          members: nextMembers,
          memberIds: nextIds,
          updatedAt,
        });
      }
    } else {
      setGroups((prev) =>
        prev.map((g) =>
          g.id === activeGroup.id
            ? { ...g, members: nextMembers, memberIds: nextIds, updatedAt }
            : g,
        ),
      );
    }
    setNewMemberName("");
    setNewMemberEmail("");
    setShowAddMember(false);
    notify(`Added ${newMember.name}`);
  };

  const handleSaveExpense = async (
    payload: Omit<Expense, "id" | "createdAt" | "updatedAt">,
    existingId?: string,
  ) => {
    const now = new Date().toISOString();
    if (mode === "firebase") {
      const db = getFirebaseDb();
      if (!db) return;
      if (existingId) {
        await updateDoc(doc(db, "expenses", existingId), { ...payload, updatedAt: now });
        notify("Expense updated");
      } else {
        await addDoc(collection(db, "expenses"), {
          ...payload,
          createdAt: now,
          updatedAt: now,
        });
        notify("Expense added");
      }
    } else {
      if (existingId) {
        setExpenses((prev) =>
          prev.map((e) =>
            e.id === existingId ? { ...e, ...payload, updatedAt: now } : e,
          ),
        );
        notify("Expense updated");
      } else {
        const created: Expense = {
          id: makeId("exp"),
          ...payload,
          createdAt: now,
          updatedAt: now,
        };
        setExpenses((prev) => [created, ...prev]);
        notify("Expense added");
      }
    }
  };

  const handleDeleteExpense = async (exp: Expense) => {
    if (mode === "firebase") {
      const db = getFirebaseDb();
      if (db) await deleteDoc(doc(db, "expenses", exp.id));
    } else {
      setExpenses((prev) => prev.filter((e) => e.id !== exp.id));
      setComments((prev) => prev.filter((c) => c.expenseId !== exp.id));
    }
    setExpandedExpenseId(null);
    notify("Expense deleted");
  };

  const handleSaveSettlement = async (
    payload: Omit<Settlement, "id" | "createdAt">,
  ) => {
    const now = new Date().toISOString();
    if (mode === "firebase") {
      const db = getFirebaseDb();
      if (!db) return;
      await addDoc(collection(db, "settlements"), { ...payload, createdAt: now });
    } else {
      const created: Settlement = { id: makeId("set"), ...payload, createdAt: now };
      setSettlements((prev) => [created, ...prev]);
    }
    notify("Settlement recorded");
  };

  const handleAddComment = async (exp: Expense) => {
    if (!user || !commentDraft.trim()) return;
    const now = new Date().toISOString();
    const payload: Omit<ExpenseComment, "id"> = {
      expenseId: exp.id,
      groupId: exp.groupId,
      authorUid: user.uid,
      authorName: user.name,
      body: commentDraft.trim(),
      createdAt: now,
    };
    if (mode === "firebase") {
      const db = getFirebaseDb();
      if (db) await addDoc(collection(db, "comments"), payload);
    } else {
      setComments((prev) => [...prev, { id: makeId("cmt"), ...payload }]);
    }
    setCommentDraft("");
  };

  // Group expenses by date for sticky headers
  const groupedByDate = useMemo(() => {
    const map = new Map<string, Expense[]>();
    const source = view === "overview" ? expenses.slice(0, 20) : groupExpenses;
    for (const exp of source) {
      const list = map.get(exp.date) ?? [];
      list.push(exp);
      map.set(exp.date, list);
    }
    return Array.from(map.entries()).sort((a, b) => b[0].localeCompare(a[0]));
  }, [view, expenses, groupExpenses]);

  const activityFeed = useMemo(() => {
    const items: Array<{
      id: string;
      kind: "expense" | "settlement";
      date: string;
      createdAt: string;
      title: string;
      subtitle: string;
      amountCents: number;
      currency: CurrencyCode;
    }> = [];
    for (const exp of expenses) {
      const grp = groups.find((g) => g.id === exp.groupId);
      items.push({
        id: exp.id,
        kind: "expense",
        date: exp.date,
        createdAt: exp.createdAt,
        title: exp.description,
        subtitle: `${labelFor(exp.paidByUid)} paid · ${grp?.name ?? "Group"}`,
        amountCents: exp.totalCents,
        currency: exp.currency,
      });
    }
    for (const s of settlements) {
      const grp = groups.find((g) => g.id === s.groupId);
      items.push({
        id: s.id,
        kind: "settlement",
        date: s.date,
        createdAt: s.createdAt,
        title: `${labelFor(s.fromUid)} paid ${labelFor(s.toUid)}`,
        subtitle: `Settled via ${s.method.replace("_", " ")} · ${grp?.name ?? "Group"}`,
        amountCents: s.amountCents,
        currency: s.currency,
      });
    }
    return items.sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
    );
  }, [expenses, settlements, groups, user, membersById]);

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[var(--bg-canvas)] text-sm text-[var(--ink-secondary)]">
        Loading SplitLedger...
      </div>
    );
  }

  if (mode === "auth" || !user) {
    return (
      <AuthGate
        isFirebaseConfigured={isFirebaseConfigured}
        error={authError}
        busy={authBusy}
        onGoogleSignIn={handleGoogleSignIn}
        onEmailAuth={handleEmailAuth}
        onContinueLocal={handleContinueLocal}
      />
    );
  }

  const navItems: Array<{ id: NavView; label: string; icon: typeof Home }> = [
    { id: "overview", label: "Overview", icon: Home },
    { id: "groups", label: "Groups", icon: Users },
    { id: "friends", label: "Friends", icon: Wallet },
    { id: "activity", label: "Activity", icon: Activity },
    { id: "settings", label: "Settings", icon: Settings },
  ];

  const userShareForExpense = (exp: Expense) => {
    const mySplit = exp.splits.find((s) => s.uid === user.uid)?.amountCents ?? 0;
    if (exp.paidByUid === user.uid) return exp.totalCents - mySplit;
    return -mySplit;
  };

  return (
    <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--ink-primary)] flex">
      {/* Desktop Left Sidebar */}
      <aside className="hidden md:flex w-60 shrink-0 flex-col border-r border-[var(--border-hairline)] bg-[#F2F0EA] sticky top-0 h-screen">
        <div className="px-5 py-4 border-b border-[var(--border-hairline)] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="h-6 w-6 rounded bg-[var(--ink-primary)] flex items-center justify-center text-white text-[11px] font-semibold">
              SL
            </div>
            <span className="text-sm font-semibold tracking-tight">SplitLedger</span>
          </div>
          <span className="text-[10px] font-medium uppercase tracking-wider px-1.5 py-0.5 rounded bg-[var(--bg-surface)] border border-[var(--border-hairline)] text-[var(--ink-muted)]">
            {mode === "firebase" ? "Cloud" : "Local"}
          </span>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          <div className="space-y-0.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = view === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setView(item.id)}
                  className={`w-full flex items-center gap-2.5 px-2.5 py-2 rounded text-[13px] font-medium transition-colors duration-150 ${
                    active
                      ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] border border-[var(--border-hairline)]"
                      : "text-[var(--ink-secondary)] hover:bg-[#e9e6de] hover:text-[var(--ink-primary)] border border-transparent"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" strokeWidth={1.6} />
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="space-y-1.5">
            <div className="px-2.5 flex items-center justify-between">
              <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                Groups
              </span>
              <button
                type="button"
                onClick={() => setGroupModalOpen(true)}
                className="p-0.5 rounded text-[var(--ink-muted)] hover:text-[var(--ink-primary)]"
                aria-label="New group"
              >
                <Plus className="h-3.5 w-3.5" />
              </button>
            </div>

            {groups.length === 0 ? (
              <p className="px-2.5 text-xs text-[var(--ink-muted)]">No groups yet.</p>
            ) : (
              groups.map((g) => {
                const selected = view === "groups" && activeGroup?.id === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      setSelectedGroupId(g.id);
                      setView("groups");
                    }}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded text-[13px] transition-colors duration-150 ${
                      selected
                        ? "bg-[var(--bg-surface)] text-[var(--ink-primary)] font-medium border border-[var(--border-hairline)]"
                        : "text-[var(--ink-secondary)] hover:bg-[#e9e6de] border border-transparent"
                    }`}
                  >
                    <span className="truncate">{g.name}</span>
                    <span className="text-[10px] font-medium text-[var(--ink-muted)] shrink-0 ml-2">
                      {g.currency}
                    </span>
                  </button>
                );
              })
            )}
          </div>
        </nav>

        <div className="px-4 py-3 border-t border-[var(--border-hairline)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="h-7 w-7 rounded-full bg-[var(--ink-primary)] text-white flex items-center justify-center text-[11px] font-medium shrink-0">
              {getInitials(user.name)}
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium truncate">{user.name}</p>
              <p className="text-[11px] text-[var(--ink-muted)] truncate">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleSignOut}
            className="p-1.5 rounded text-[var(--ink-muted)] hover:text-[var(--ink-primary)] hover:bg-[#e9e6de]"
            aria-label="Sign out"
            title="Sign out"
          >
            <LogOut className="h-3.5 w-3.5" />
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <main className="flex-1 min-w-0 pb-20 md:pb-8">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 bg-[var(--bg-canvas)]/95 backdrop-blur-sm border-b border-[var(--border-hairline)] px-4 sm:px-8 h-14 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <h1 className="font-display text-2xl tracking-tight truncate">
              {view === "overview"
                ? "Ledger Overview"
                : view === "groups"
                  ? activeGroup?.name ?? "Groups"
                  : view === "friends"
                    ? "Friends"
                    : view === "activity"
                      ? "Activity Log"
                      : "Settings"}
            </h1>
            {mode === "local" && (
              <span className="hidden sm:inline-flex text-[11px] font-medium px-2 py-0.5 rounded bg-[var(--owe-bg)] text-[var(--owe-fg)] border border-[#ebd7bf]">
                Local preview
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeGroup && (view === "overview" || view === "groups") && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setSettleTransfer(null);
                    setSettleModalOpen(true);
                  }}
                  className="h-8 px-3 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--ink-primary)] transition-colors duration-150"
                >
                  Settle up
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setEditingExpense(null);
                    setExpenseModalOpen(true);
                  }}
                  className="h-8 px-3 rounded bg-[var(--ink-primary)] hover:bg-[#2b2b29] text-white text-xs font-medium flex items-center gap-1.5 transition-colors duration-150"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Add expense</span>
                  <span className="sm:hidden">Add</span>
                </button>
              </>
            )}
          </div>
        </header>

        <div className="max-w-5xl mx-auto px-4 sm:px-8 py-6 space-y-6">
          {/* OVERVIEW */}
          {view === "overview" && (
            <>
              {/* Net Balance Strip (restrained, hairline-divided) */}
              <section className="grid grid-cols-1 sm:grid-cols-3 bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-md divide-y sm:divide-y-0 sm:divide-x divide-[var(--border-hairline)]">
                <div className="p-4 sm:p-5 space-y-1">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                    Total net balance
                  </p>
                  {overallNetByCurrency.size === 0 ? (
                    <p className="text-2xl font-semibold tabular-nums text-[var(--ink-primary)]">
                      All settled
                    </p>
                  ) : (
                    <div className="space-y-0.5">
                      {Array.from(overallNetByCurrency.entries()).map(([curr, amt]) => (
                        <p
                          key={curr}
                          className={`text-2xl font-semibold tabular-nums ${
                            amt > 0 ? "text-[var(--owed-fg)]" : "text-[var(--owe-fg)]"
                          }`}
                        >
                          {formatMoney(amt, curr, true)}
                        </p>
                      ))}
                    </div>
                  )}
                </div>

                <div className="p-4 sm:p-5 space-y-1">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                    Active groups
                  </p>
                  <p className="text-2xl font-semibold tabular-nums">{groups.length}</p>
                  <p className="text-xs text-[var(--ink-secondary)]">
                    {expenses.length} recorded expenses
                  </p>
                </div>

                <div className="p-4 sm:p-5 space-y-1">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                    Shortcut
                  </p>
                  <p className="text-sm text-[var(--ink-secondary)] pt-1">
                    Press{" "}
                    <kbd className="px-1.5 py-0.5 rounded border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[11px] font-semibold">
                      N
                    </kbd>{" "}
                    anywhere to record a new expense quickly.
                  </p>
                </div>
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                {/* Recent Expenses */}
                <div className="lg:col-span-8 space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                      Recent ledger entries
                    </h2>
                    <button
                      type="button"
                      onClick={() => exportLedgerCsv(expenses, settlements, membersById)}
                      className="text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center gap-1"
                    >
                      <Download className="h-3.5 w-3.5" /> Export CSV
                    </button>
                  </div>

                  {groupedByDate.length === 0 ? (
                    <EmptyLedger
                      title="No expenses recorded yet"
                      subtitle="Create a group or add your first shared expense to start tracking balances."
                      ctaLabel="Add expense"
                      onAction={() => {
                        if (activeGroup) {
                          setEditingExpense(null);
                          setExpenseModalOpen(true);
                        } else {
                          setGroupModalOpen(true);
                        }
                      }}
                    />
                  ) : (
                    <LedgerFeed
                      groupedByDate={groupedByDate}
                      expandedId={expandedExpenseId}
                      onToggle={(id) =>
                        setExpandedExpenseId((prev) => (prev === id ? null : id))
                      }
                      labelFor={labelFor}
                      userShareForExpense={userShareForExpense}
                      comments={comments}
                      commentDraft={commentDraft}
                      onCommentDraftChange={setCommentDraft}
                      onAddComment={handleAddComment}
                      onEdit={(exp) => {
                        setSelectedGroupId(exp.groupId);
                        setEditingExpense(exp);
                        setExpenseModalOpen(true);
                      }}
                      onDelete={handleDeleteExpense}
                    />
                  )}
                </div>

                {/* Suggested Settlements Rail */}
                <div className="lg:col-span-4 space-y-3">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                    Who owes whom
                  </h2>
                  <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-md divide-y divide-[var(--border-hairline)]">
                    {friendBalances.length === 0 ? (
                      <div className="p-5 text-center space-y-1">
                        <p className="text-sm font-medium">All balances settled</p>
                        <p className="text-xs text-[var(--ink-muted)]">
                          No pending transfers across your groups.
                        </p>
                      </div>
                    ) : (
                      friendBalances.map((fb) => (
                        <div
                          key={`${fb.uid}-${fb.currency}`}
                          className="p-3.5 flex items-center justify-between gap-2"
                        >
                          <div className="min-w-0">
                            <p className="text-sm font-medium truncate">{fb.name}</p>
                            <p className="text-xs text-[var(--ink-muted)]">
                              {fb.netCents > 0 ? "owes you" : "you owe"}
                            </p>
                          </div>
                          <span
                            className={`text-sm font-semibold tabular-nums shrink-0 ${
                              fb.netCents > 0
                                ? "text-[var(--owed-fg)]"
                                : "text-[var(--owe-fg)]"
                            }`}
                          >
                            {formatMoney(Math.abs(fb.netCents), fb.currency)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </div>
            </>
          )}

          {/* GROUPS */}
          {view === "groups" && (
            <>
              {!activeGroup ? (
                <EmptyLedger
                  title="No groups created yet"
                  subtitle="Organize shared expenses by trip, apartment, or household."
                  ctaLabel="Create group"
                  onAction={() => setGroupModalOpen(true)}
                />
              ) : (
                <div className="space-y-5">
                  {/* Mobile group switcher */}
                  <div className="flex md:hidden items-center gap-2 overflow-x-auto pb-1">
                    {groups.map((g) => (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() => setSelectedGroupId(g.id)}
                        className={`px-3 py-1.5 rounded text-xs font-medium whitespace-nowrap border ${
                          g.id === activeGroup.id
                            ? "bg-[var(--ink-primary)] text-white border-[var(--ink-primary)]"
                            : "bg-[var(--bg-surface)] text-[var(--ink-secondary)] border-[var(--border-hairline)]"
                        }`}
                      >
                        {g.name}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setGroupModalOpen(true)}
                      className="px-2.5 py-1.5 rounded text-xs font-medium whitespace-nowrap border border-dashed border-[var(--border-strong)] text-[var(--ink-secondary)]"
                    >
                      + New
                    </button>
                  </div>

                  {/* Group controls bar */}
                  <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-md p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-medium text-[var(--ink-muted)]">
                        {activeGroup.members.length} members:
                      </span>
                      {activeGroup.members.map((m) => (
                        <span
                          key={m.uid}
                          className="text-xs px-2 py-0.5 rounded bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                        >
                          {m.uid === user.uid ? "You" : m.name}
                        </span>
                      ))}
                      <button
                        type="button"
                        onClick={() => setShowAddMember((v) => !v)}
                        className="text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center gap-1 px-1.5 py-0.5"
                      >
                        <UserPlus className="h-3.5 w-3.5" /> Add
                      </button>
                    </div>

                    <div className="flex items-center gap-3">
                      <label className="flex items-center gap-2 text-xs font-medium text-[var(--ink-secondary)] cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activeGroup.simplifyDebts}
                          onChange={() => handleToggleSimplify(activeGroup)}
                          className="accent-[var(--ink-primary)]"
                        />
                        Simplify debts
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          exportLedgerCsv(
                            groupExpenses,
                            groupSettlements,
                            membersById,
                            activeGroup.name,
                          )
                        }
                        className="text-xs font-medium text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] flex items-center gap-1"
                      >
                        <Download className="h-3.5 w-3.5" /> CSV
                      </button>
                    </div>
                  </div>

                  {showAddMember && (
                    <form
                      onSubmit={handleAddMember}
                      className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-md p-3.5 flex flex-wrap gap-2"
                    >
                      <input
                        type="text"
                        required
                        placeholder="Member name"
                        value={newMemberName}
                        onChange={(e) => setNewMemberName(e.target.value)}
                        className="flex-1 min-w-[140px] h-8 px-2.5 rounded border border-[var(--border-hairline)] text-xs outline-none focus:border-[var(--ink-primary)]"
                      />
                      <input
                        type="email"
                        placeholder="Email (optional)"
                        value={newMemberEmail}
                        onChange={(e) => setNewMemberEmail(e.target.value)}
                        className="flex-1 min-w-[160px] h-8 px-2.5 rounded border border-[var(--border-hairline)] text-xs outline-none focus:border-[var(--ink-primary)]"
                      />
                      <button
                        type="submit"
                        className="h-8 px-3 rounded bg-[var(--ink-primary)] text-white text-xs font-medium"
                      >
                        Add member
                      </button>
                    </form>
                  )}

                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                    {/* Group Expenses */}
                    <div className="lg:col-span-8 space-y-3">
                      <div className="relative">
                        <Search className="h-3.5 w-3.5 text-[var(--ink-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          value={searchQuery}
                          onChange={(e) => setSearchQuery(e.target.value)}
                          placeholder="Filter expenses by description or category..."
                          className="w-full h-9 pl-8 pr-3 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs outline-none focus:border-[var(--ink-primary)]"
                        />
                      </div>

                      {groupedByDate.length === 0 ? (
                        <EmptyLedger
                          title="No expenses in this group yet"
                          subtitle="Add a bill to calculate shares and simplify balances automatically."
                          ctaLabel="Add expense"
                          onAction={() => {
                            setEditingExpense(null);
                            setExpenseModalOpen(true);
                          }}
                        />
                      ) : (
                        <LedgerFeed
                          groupedByDate={groupedByDate}
                          expandedId={expandedExpenseId}
                          onToggle={(id) =>
                            setExpandedExpenseId((prev) => (prev === id ? null : id))
                          }
                          labelFor={labelFor}
                          userShareForExpense={userShareForExpense}
                          comments={comments}
                          commentDraft={commentDraft}
                          onCommentDraftChange={setCommentDraft}
                          onAddComment={handleAddComment}
                          onEdit={(exp) => {
                            setEditingExpense(exp);
                            setExpenseModalOpen(true);
                          }}
                          onDelete={handleDeleteExpense}
                        />
                      )}
                    </div>

                    {/* Transfer Plan Rail */}
                    <div className="lg:col-span-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <h2 className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-muted)]">
                          Settlement plan
                        </h2>
                        {groupDirectTransfers.length > groupSimplifiedTransfers.length && (
                          <span className="text-[11px] font-medium text-[var(--owed-fg)] tabular-nums">
                            {groupDirectTransfers.length} → {groupSimplifiedTransfers.length} transfers
                          </span>
                        )}
                      </div>

                      <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-md divide-y divide-[var(--border-hairline)]">
                        {shownTransfers.length === 0 ? (
                          <div className="p-5 text-center space-y-1">
                            <p className="text-sm font-medium">Group is settled up</p>
                            <p className="text-xs text-[var(--ink-muted)]">
                              Every member balance is zero.
                            </p>
                          </div>
                        ) : (
                          shownTransfers.map((t, idx) => (
                            <div
                              key={`${t.fromUid}-${t.toUid}-${t.currency}-${idx}`}
                              className="p-3.5 space-y-2"
                            >
                              <div className="flex items-center justify-between gap-2 text-sm">
                                <span className="truncate">
                                  <span className="font-medium">{labelFor(t.fromUid)}</span>{" "}
                                  <span className="text-[var(--ink-muted)]">→</span>{" "}
                                  <span className="font-medium">{labelFor(t.toUid)}</span>
                                </span>
                                <span className="tabular-nums font-semibold text-[var(--ink-primary)] shrink-0">
                                  {formatMoney(t.amountCents, t.currency)}
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  setSettleTransfer(t);
                                  setSettleModalOpen(true);
                                }}
                                className="w-full h-7 rounded border border-[var(--border-hairline)] hover:bg-[var(--bg-subtle)] text-xs font-medium text-[var(--owed-fg)] flex items-center justify-center gap-1"
                              >
                                <ArrowLeftRight className="h-3 w-3" /> Record payment
                              </button>
                            </div>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </>
          )}

          {/* FRIENDS */}
          {view === "friends" && (
            <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-md divide-y divide-[var(--border-hairline)]">
              {friendBalances.length === 0 ? (
                <div className="p-10 text-center space-y-1">
                  <p className="text-sm font-medium">Everyone is settled up</p>
                  <p className="text-xs text-[var(--ink-muted)]">
                    Shared balances across all groups appear here automatically.
                  </p>
                </div>
              ) : (
                friendBalances.map((fb) => (
                  <div
                    key={`${fb.uid}-${fb.currency}`}
                    className="px-5 py-3.5 flex items-center justify-between gap-4"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-8 w-8 rounded-full bg-[var(--bg-subtle)] border border-[var(--border-hairline)] flex items-center justify-center text-xs font-medium shrink-0">
                        {getInitials(fb.name)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{fb.name}</p>
                        <p className="text-xs text-[var(--ink-muted)] truncate">
                          {fb.email || (fb.netCents > 0 ? "owes you" : "you owe")}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`text-sm font-semibold tabular-nums ${
                          fb.netCents > 0 ? "text-[var(--owed-fg)]" : "text-[var(--owe-fg)]"
                        }`}
                      >
                        {formatMoney(Math.abs(fb.netCents), fb.currency)}
                      </p>
                      <p className="text-[11px] text-[var(--ink-muted)]">
                        {fb.netCents > 0 ? "owes you" : "you owe"}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}

          {/* ACTIVITY */}
          {view === "activity" && (
            <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-md divide-y divide-[var(--border-hairline)]">
              {activityFeed.length === 0 ? (
                <div className="p-10 text-center text-sm text-[var(--ink-muted)]">
                  No activity recorded yet.
                </div>
              ) : (
                activityFeed.map((item) => (
                  <div
                    key={`${item.kind}-${item.id}`}
                    className="px-5 py-3.5 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium truncate">{item.title}</p>
                      <p className="text-xs text-[var(--ink-muted)] truncate">
                        {item.subtitle} · {formatDateShort(item.date)}
                      </p>
                    </div>
                    <span
                      className={`text-sm font-semibold tabular-nums shrink-0 ${
                        item.kind === "settlement"
                          ? "text-[var(--owed-fg)]"
                          : "text-[var(--ink-primary)]"
                      }`}
                    >
                      {formatMoney(item.amountCents, item.currency)}
                    </span>
                  </div>
                ))
              )}
            </div>
          )}

          {/* SETTINGS */}
          {view === "settings" && (
            <div className="max-w-xl space-y-4">
              <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-md p-5 space-y-3">
                <h2 className="text-sm font-semibold">Storage &amp; Authentication</h2>
                <p className="text-xs leading-relaxed text-[var(--ink-secondary)]">
                  Current mode:{" "}
                  <strong className="text-[var(--ink-primary)]">
                    {mode === "firebase" ? "Firebase Cloud (Auth + Firestore)" : "Local Browser Workspace"}
                  </strong>
                  . To enable live Google Sign-In and multi-device Cloud Firestore sync,
                  add your Firebase Web SDK keys to <code className="text-[11px] bg-[var(--bg-subtle)] px-1 py-0.5 rounded">.env.local</code>{" "}
                  (or Vercel Project Environment Variables) and deploy <code className="text-[11px] bg-[var(--bg-subtle)] px-1 py-0.5 rounded">firestore.rules</code>.
                </p>
              </div>

              <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-md p-5 flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-sm font-semibold">Full ledger backup</h2>
                  <p className="text-xs text-[var(--ink-muted)]">
                    Download all expenses and settlements as an RFC-4180 CSV file.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => exportLedgerCsv(expenses, settlements, membersById)}
                  className="h-8 px-3 rounded border border-[var(--border-strong)] text-xs font-medium hover:bg-[var(--bg-subtle)] shrink-0"
                >
                  Export CSV
                </button>
              </div>

              {mode === "local" && (
                <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-md p-5 flex items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-semibold">Reset sample ledger</h2>
                    <p className="text-xs text-[var(--ink-muted)]">
                      Restore the initial Indiranagar Flat &amp; North Goa sample groups.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={handleResetDemo}
                    className="h-8 px-3 rounded border border-[var(--border-strong)] text-xs font-medium hover:bg-[var(--bg-subtle)] shrink-0"
                  >
                    Reset data
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </main>

      {/* Mobile Bottom Nav */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-[var(--bg-surface)] border-t border-[var(--border-hairline)] flex items-center justify-around h-14">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = view === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setView(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 px-2 py-1 text-[10px] font-medium ${
                active ? "text-[var(--ink-primary)]" : "text-[var(--ink-muted)]"
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={active ? 2 : 1.6} />
              {item.label}
            </button>
          );
        })}
      </nav>

      {/* Toast */}
      {toast && (
        <div className="fixed bottom-16 md:bottom-6 right-4 md:right-6 z-50 px-3.5 py-2 rounded bg-[var(--ink-primary)] text-white text-xs font-medium">
          {toast}
        </div>
      )}

      {/* Modals */}
      {expenseModalOpen && activeGroup && (
        <ExpenseModal
          group={activeGroup}
          currentUserId={user.uid}
          initialExpense={editingExpense}
          onClose={() => {
            setExpenseModalOpen(false);
            setEditingExpense(null);
          }}
          onSave={handleSaveExpense}
        />
      )}

      {settleModalOpen && activeGroup && (
        <SettleModal
          group={activeGroup}
          currentUserId={user.uid}
          initialTransfer={settleTransfer}
          onClose={() => {
            setSettleModalOpen(false);
            setSettleTransfer(null);
          }}
          onSave={handleSaveSettlement}
        />
      )}

      {groupModalOpen && (
        <GroupModal
          onClose={() => setGroupModalOpen(false)}
          onCreate={handleCreateGroup}
        />
      )}
    </div>
  );
}

function EmptyLedger({
  title,
  subtitle,
  ctaLabel,
  onAction,
}: {
  title: string;
  subtitle: string;
  ctaLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-md p-10 text-center space-y-3">
      <div className="space-y-1">
        <p className="text-sm font-semibold">{title}</p>
        <p className="text-xs text-[var(--ink-muted)] max-w-xs mx-auto">{subtitle}</p>
      </div>
      <button
        type="button"
        onClick={onAction}
        className="h-8 px-3.5 rounded bg-[var(--ink-primary)] hover:bg-[#2b2b29] text-white text-xs font-medium"
      >
        {ctaLabel}
      </button>
    </div>
  );
}

function LedgerFeed({
  groupedByDate,
  expandedId,
  onToggle,
  labelFor,
  userShareForExpense,
  comments,
  commentDraft,
  onCommentDraftChange,
  onAddComment,
  onEdit,
  onDelete,
}: {
  groupedByDate: Array<[string, Expense[]]>;
  expandedId: string | null;
  onToggle: (id: string) => void;
  labelFor: (uid: string) => string;
  userShareForExpense: (exp: Expense) => number;
  comments: ExpenseComment[];
  commentDraft: string;
  onCommentDraftChange: (v: string) => void;
  onAddComment: (exp: Expense) => Promise<void>;
  onEdit: (exp: Expense) => void;
  onDelete: (exp: Expense) => Promise<void>;
}) {
  return (
    <div className="bg-[var(--bg-surface)] border border-[var(--border-hairline)] rounded-md overflow-hidden">
      {groupedByDate.map(([date, list]) => (
        <div key={date}>
          <div className="px-4 py-1.5 bg-[var(--bg-subtle)] border-y first:border-t-0 border-[var(--border-hairline)] text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
            {formatDateHeader(date)}
          </div>
          <div className="divide-y divide-[var(--border-hairline)]">
            {list.map((exp) => {
              const delta = userShareForExpense(exp);
              const isOpen = expandedId === exp.id;
              const expComments = comments.filter((c) => c.expenseId === exp.id);
              return (
                <div key={exp.id}>
                  <button
                    type="button"
                    onClick={() => onToggle(exp.id)}
                    className="w-full px-4 py-3 flex items-center justify-between gap-3 text-left hover:bg-[#faf9f6] transition-colors duration-150"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="h-8 w-8 rounded border border-[var(--border-hairline)] bg-[var(--bg-canvas)] flex items-center justify-center text-[var(--ink-secondary)] shrink-0">
                        <CategoryIcon category={exp.category} />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate text-[var(--ink-primary)]">
                          {exp.description}
                        </p>
                        <p className="text-xs text-[var(--ink-muted)] truncate">
                          {labelFor(exp.paidByUid)} paid{" "}
                          <span className="tabular-nums">
                            {formatMoney(exp.totalCents, exp.currency)}
                          </span>{" "}
                          · {exp.splitType}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        {delta === 0 ? (
                          <p className="text-xs text-[var(--ink-muted)]">not involved</p>
                        ) : (
                          <>
                            <p
                              className={`text-sm font-semibold tabular-nums ${
                                delta > 0
                                  ? "text-[var(--owed-fg)]"
                                  : "text-[var(--owe-fg)]"
                              }`}
                            >
                              {formatMoney(Math.abs(delta), exp.currency)}
                            </p>
                            <p className="text-[11px] text-[var(--ink-muted)]">
                              {delta > 0 ? "you lent" : "you borrowed"}
                            </p>
                          </>
                        )}
                      </div>
                      {isOpen ? (
                        <ChevronUp className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5 text-[var(--ink-muted)]" />
                      )}
                    </div>
                  </button>

                  {isOpen && (
                    <div className="px-4 pb-4 pt-2 bg-[#faf9f6] border-t border-[var(--border-hairline)] space-y-3 text-xs">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)]">
                            Split breakdown
                          </p>
                          <ul className="space-y-1">
                            {exp.splits.map((s) => (
                              <li
                                key={s.uid}
                                className="flex items-center justify-between text-[var(--ink-secondary)]"
                              >
                                <span>{labelFor(s.uid)}</span>
                                <span className="tabular-nums font-medium text-[var(--ink-primary)]">
                                  {formatMoney(s.amountCents, exp.currency)}
                                </span>
                              </li>
                            ))}
                          </ul>
                        </div>

                        <div className="space-y-2 flex flex-col justify-between">
                          {exp.notes && (
                            <p className="text-[var(--ink-secondary)] italic">“{exp.notes}”</p>
                          )}
                          <div className="flex items-center gap-2 sm:justify-end">
                            <button
                              type="button"
                              onClick={() => onEdit(exp)}
                              className="h-7 px-2.5 rounded border border-[var(--border-strong)] bg-[var(--bg-surface)] text-xs font-medium flex items-center gap-1 hover:bg-[var(--bg-subtle)]"
                            >
                              <Pencil className="h-3 w-3" /> Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => onDelete(exp)}
                              className="h-7 px-2.5 rounded border border-[#f5c2c0] bg-[var(--bg-surface)] text-[var(--danger-fg)] text-xs font-medium flex items-center gap-1 hover:bg-[#fef2f2]"
                            >
                              <Trash2 className="h-3 w-3" /> Delete
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Comments */}
                      <div className="pt-2 border-t border-[var(--border-hairline)] space-y-2">
                        <p className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-muted)] flex items-center gap-1">
                          <MessageSquare className="h-3 w-3" /> Notes ({expComments.length})
                        </p>
                        {expComments.map((c) => (
                          <div key={c.id} className="text-xs">
                            <span className="font-medium text-[var(--ink-primary)]">
                              {c.authorName}:
                            </span>{" "}
                            <span className="text-[var(--ink-secondary)]">{c.body}</span>
                          </div>
                        ))}
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={commentDraft}
                            onChange={(e) => onCommentDraftChange(e.target.value)}
                            placeholder="Add a note..."
                            className="flex-1 h-7 px-2.5 rounded border border-[var(--border-hairline)] bg-[var(--bg-surface)] text-xs outline-none focus:border-[var(--ink-primary)]"
                            onKeyDown={(e) => {
                              if (e.key === "Enter") {
                                e.preventDefault();
                                void onAddComment(exp);
                              }
                            }}
                          />
                          <button
                            type="button"
                            onClick={() => void onAddComment(exp)}
                            className="h-7 px-3 rounded bg-[var(--ink-primary)] text-white text-xs font-medium"
                          >
                            Post
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
