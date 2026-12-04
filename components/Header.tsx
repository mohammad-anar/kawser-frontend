"use client";

import { useState, useEffect } from "react";
import Link from "next/link";
import { LogOut, Shield } from "lucide-react";
import { useAppDispatch, useAppSelector } from "@/lib/redux/hooks";
import { logout } from "@/lib/redux/slices/authSlice";
import Image from "next/image";
import ThemeToggle from "./ThemeToggle";

interface HeaderProps {
  onOrderClick: () => void;
}

export default function Header({ onOrderClick }: HeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const [localUser, setLocalUser] = useState<{ name?: string; role?: string; phone?: string } | null>(null);
  const dispatch = useAppDispatch();
  const { user, isAuthenticated } = useAppSelector((state) => state.auth);

  useEffect(() => {
    try {
      const u = localStorage.getItem("pc_user");
      if (u) {
        setLocalUser(JSON.parse(u));
      }
    } catch {
      // ignore
    }
  }, [user]);

  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 15);
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleLogout = () => {
    dispatch(logout());
    setLocalUser(null);
  };

  const currentUser = user || localUser;
  const isAdmin = currentUser?.role === "admin";
  const isAuth = isAuthenticated || Boolean(currentUser);

  return (
    <header className="fixed top-0 left-0 right-0 z-50 transition-all duration-300">
      {/* Top Announcement Bar */}
      <div className="announcement-bar text-white bg-gradient-to-r from-blue-700 to-blue-600 dark:from-blue-800 dark:to-blue-900 text-center py-2 px-3 text-xs sm:text-sm md:text-[15px] font-black flex items-center justify-center gap-2 sm:gap-3 shadow-md">
        <span>🚀 সারাদেশে ফ্রি হোম ডেলিভারি</span>
        <span className="hidden xs:inline">•</span>
        <span className="hidden xs:inline">পণ্য দেখে পেমেন্ট</span>
        <span>•</span>
        <span>ক্যাশ অন ডেলিভারি ✅</span>
      </div>

      {/* Main Navbar */}
      <div
        className={`transition-all duration-300 ${scrolled
          ? "bg-white/98 dark:bg-[#080817]/98 backdrop-blur-md shadow-md shadow-blue-100/60 dark:shadow-none border-b border-blue-100 dark:border-slate-800"
          : "bg-white/90 dark:bg-[#080817]/90 backdrop-blur-sm border-b border-slate-100 dark:border-slate-800"
          }`}
      >
        <div className="max-w-6xl mx-auto px-4 py-2.5 sm:py-3 flex items-center justify-between">
          {/* Logo */}
          <Link
            href="/"
            className="flex items-center gap-2 group transition-transform duration-200 hover:scale-105"
            title="হোম পেজ"
          >
            <div className="w-16 sm:w-16 overflow-hidden rounded-xl">
              <Image
                src="/logo.jpeg"
                width={60}
                height={60}
                alt="Care Zone BD - টপ নচ প্রিমিয়াম সিলিকন স্লিভ বাংলাদেশ"
                priority
                className="h-auto w-full object-contain"
              />
            </div>
          </Link>

          {/* Right Action Icons & Buttons */}
          <div className="flex items-center gap-2 sm:gap-3">
            {/* Theme Toggle Button */}
            <ThemeToggle />

            {/* Desktop Auth Controls (only when already logged in) */}
            {isAuth && currentUser && (
              <div className="hidden md:flex items-center gap-2">
                {isAdmin ? (
                  <Link
                    href="/admin"
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-blue-50 dark:bg-blue-950/80 hover:bg-blue-100 dark:hover:bg-blue-900 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-800 text-xs sm:text-sm font-bold transition-all cursor-pointer"
                    title="এডমিন ড্যাশবোর্ডে যান"
                  >
                    <Shield size={14} className="text-blue-600 dark:text-blue-400" />
                    <span>{currentUser.name || "এডমিন"}</span>
                  </Link>
                ) : (
                  <span className="text-slate-800 dark:text-slate-200 text-xs sm:text-sm font-semibold max-w-[120px] truncate">
                    {currentUser.name}
                  </span>
                )}
                <button
                  onClick={handleLogout}
                  title="লগআউট"
                  className="text-slate-500 dark:text-slate-400 hover:text-red-500 dark:hover:text-red-400 transition-colors p-1.5 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/40 cursor-pointer"
                >
                  <LogOut size={18} />
                </button>
              </div>
            )}

            {/* Mobile Admin Quick Badge (If logged in as admin) */}
            {isAdmin && (
              <Link
                href="/admin"
                className="md:hidden flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-500/20 active:scale-95 transition-all cursor-pointer"
                title="এডমিন ড্যাশবোর্ডে প্রবেশ করুন"
              >
                <Shield size={13} />
                <span>এডমিন</span>
              </Link>
            )}

            {/* Order CTA Button */}
            <button
              onClick={onOrderClick}
              className="btn-gold text-xs sm:text-sm px-3.5 sm:px-5 py-2 sm:py-2.5 rounded-xl pulse-gold font-black cursor-pointer whitespace-nowrap shadow-md"
            >
              অর্ডার করুন
            </button>
          </div>
        </div>
      </div>
    </header>
  );
}
