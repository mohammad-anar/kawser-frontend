"use client";

import { useState, useEffect, useRef } from "react";
import Image from "next/image";
import { X, Loader2, CheckCircle, AlertCircle } from "lucide-react";
import { useCreateOrderMutation, useRecordIncompleteOrderMutation } from "@/lib/redux/api/orderApi";
import { useAppSelector } from "@/lib/redux/hooks";
import { getDeviceId } from "@/lib/deviceId";
import { trackMetaPurchase } from "@/lib/metaPixel";

interface OrderFormProps {
  /** True when rendered inside OrderModal; false when rendered inline on the page */
  isModal?: boolean;
  /** Modal open state (used for pre-fill, reset, and incomplete order tracking in modal mode) */
  isOpen?: boolean;
  /** Optional close handler (shown as X button in modal header) */
  onClose?: () => void;
}

interface FormData {
  customerName: string;
  phoneNumber: string;
  address: string;
  quantity: number;
}

interface FormErrors {
  customerName?: string;
  phoneNumber?: string;
  address?: string;
}

export default function OrderForm({ isModal = false, isOpen = true, onClose }: OrderFormProps) {
  const { user } = useAppSelector((state) => state.auth);
  const [createOrder, { isLoading: isCreating }] = useCreateOrderMutation();
  const [recordIncompleteOrder] = useRecordIncompleteOrderMutation();

  const [selectedVariant, setSelectedVariant] = useState<"6.7 inch" | "5.7 inch">("6.7 inch");
  const [form, setForm] = useState<FormData>({
    customerName: "",
    phoneNumber: "",
    address: "",
    quantity: 1,
  });
  const [errors, setErrors] = useState<FormErrors>({});
  const [success, setSuccess] = useState<{ orderId: string; total: number } | null>(null);
  const [serverError, setServerError] = useState("");
  const isSubmittedRef = useRef<boolean>(false);

  const unitPrice = selectedVariant === "5.7 inch" ? 1199 : 950;
  const total = unitPrice * form.quantity;

  // Pre-fill from logged-in user
  useEffect(() => {
    if (isOpen && user) {
      setForm((f) => ({
        ...f,
        customerName: user.name || f.customerName,
        phoneNumber: user.phone || f.phoneNumber,
      }));
    }
  }, [isOpen, user]);

  // Backup trigger: ensure Meta Purchase is tracked whenever order success screen is displayed
  useEffect(() => {
    if (success?.orderId && success?.total) {
      trackMetaPurchase({
        orderId: success.orderId,
        totalPrice: success.total,
        quantity: form.quantity,
        variant: selectedVariant,
        customerPhone: form.phoneNumber,
      });
    }
  }, [success, form.quantity, selectedVariant, form.phoneNumber]);

  // Converts Bengali/Devanagari digits to ASCII digits
  const normalizeBanglaPhone = (value: string): string =>
    value.replace(/[০-৯]/g, (d) => String(d.codePointAt(0)! - 0x09e6));

  const sendIncompleteOrder = () => {
    if (isSubmittedRef.current || success) return;

    const trimmedName = form.customerName.trim();
    const cleanPhone = normalizeBanglaPhone(form.phoneNumber).replace(/\s/g, "");

    if (trimmedName.length > 0 && cleanPhone.length >= 10) {
      const deviceId = getDeviceId();
      recordIncompleteOrder({
        customerName: trimmedName,
        phoneNumber: cleanPhone,
        address: form.address.trim(),
        quantity: form.quantity,
        size: selectedVariant,
        unitPrice,
        totalPrice: total,
        productName: `Top Notch Magic Condom (${selectedVariant})`,
        deviceId,
      }).catch(() => {
        // Non-critical background call
      });
    }
  };

  // Browser exit / tab close handler
  useEffect(() => {
    if (isModal && !isOpen) {
      isSubmittedRef.current = false;
      return;
    }

    const handleBeforeUnload = () => {
      if (isSubmittedRef.current || success) return;
      const trimmedName = form.customerName.trim();
      const cleanPhone = normalizeBanglaPhone(form.phoneNumber).replace(/\s/g, "");
      if (trimmedName.length > 0 && cleanPhone.length >= 10) {
        const deviceId = getDeviceId();
        const payload = JSON.stringify({
          customerName: trimmedName,
          phoneNumber: cleanPhone,
          address: form.address.trim(),
          quantity: form.quantity,
          size: selectedVariant,
          unitPrice,
          totalPrice: total,
          productName: `Top Notch Magic Condom (${selectedVariant})`,
          deviceId,
        });
        const url = `${process.env.NEXT_PUBLIC_API_URL || "https://api.carezonebd.tech/api"}/orders/incomplete`;
        if (typeof navigator !== "undefined" && navigator.sendBeacon) {
          const blob = new Blob([payload], { type: "application/json" });
          navigator.sendBeacon(url, blob);
        }
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    window.addEventListener("pagehide", handleBeforeUnload);
    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      window.removeEventListener("pagehide", handleBeforeUnload);
    };
  }, [isModal, isOpen, form, success, selectedVariant, total, unitPrice]);

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setForm((f) => ({ ...f, [name]: value }));
    if (errors[name as keyof FormErrors]) setErrors((er) => ({ ...er, [name]: undefined }));
  };

  const validate = (): boolean => {
    const newErrors: FormErrors = {};
    if (!form.customerName.trim()) {
      newErrors.customerName = "আপনার নাম আবশ্যক।";
    }
    const normalizedPhone = normalizeBanglaPhone(form.phoneNumber).replace(/\s/g, "");
    if (!normalizedPhone) {
      newErrors.phoneNumber = "ফোন নম্বর আবশ্যক।";
    } else if (!/^(?:\+88)?01[3-9]\d{8}$/.test(normalizedPhone)) {
      newErrors.phoneNumber = "সঠিক ১১ ডিজিটের বাংলাদেশি নম্বর দিন (01XXXXXXXXX)।";
    }
    if (!form.address.trim()) {
      newErrors.address = "সম্পূর্ণ ডেলিভারি ঠিকানা আবশ্যক।";
    }
    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setServerError("");
    try {
      isSubmittedRef.current = true;
      const deviceId = getDeviceId();
      const res = await createOrder({
        customerName: form.customerName,
        phoneNumber: normalizeBanglaPhone(form.phoneNumber).replace(/\s/g, ""),
        address: form.address,
        quantity: form.quantity,
        size: selectedVariant,
        unitPrice,
        userId: user?.id || undefined,
        productName: `Top Notch Magic Condom (${selectedVariant})`,
        deviceId,
      }).unwrap();

      if (typeof window !== "undefined" && res.orderId) {
        localStorage.setItem("cz_last_order", res.orderId);
        localStorage.setItem("pc_last_order", res.orderId);
        window.dispatchEvent(new CustomEvent("orderPlaced", { detail: { orderId: res.orderId } }));
      }

      // ===== Meta Pixel: Purchase Event =====
      trackMetaPurchase({
        orderId: res.orderId,
        totalPrice: res.totalPrice,
        quantity: form.quantity,
        variant: selectedVariant,
        customerPhone: form.phoneNumber,
      });
      // ===== End Meta Pixel =====

      setSuccess({ orderId: res.orderId, total: res.totalPrice });
    } catch (err: any) {
      isSubmittedRef.current = false;
      const message =
        err?.data?.message ||
        err?.message ||
        "অর্ডার দিতে ব্যর্থ হয়েছে। আবার চেষ্টা করুন।";
      setServerError(message);
    }
  };

  const resetFormState = () => {
    setSuccess(null);
    setServerError("");
    setForm({
      customerName: user?.name || "",
      phoneNumber: user?.phone || "",
      address: "",
      quantity: 1,
    });
    setSelectedVariant("6.7 inch");
    setErrors({});
  };

  const handleCloseAction = () => {
    if (isCreating) return;
    sendIncompleteOrder();
    resetFormState();
    onClose?.();
  };

  return (
    <div
      className={
        isModal
          ? "modal-content !p-0 flex flex-col max-h-[92vh] sm:max-h-[90vh] overflow-hidden border-2 border-blue-500 rounded-2xl bg-white dark:bg-slate-900"
          : "w-full max-w-lg mx-auto flex flex-col overflow-hidden border-2 border-blue-500 rounded-2xl bg-white dark:bg-slate-900 shadow-xl"
      }
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 sm:px-5 pt-4 pb-2 bg-white dark:bg-slate-900 shrink-0">
        <h2 className="text-base sm:text-lg font-black text-slate-900 dark:text-white">
          অর্ডার করতে ফর্মটি পূরণ করুন
        </h2>
        {isModal && onClose && (
          <button
            type="button"
            onClick={handleCloseAction}
            className="text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors p-1.5 rounded-full hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            aria-label="বন্ধ করুন"
          >
            <X size={20} />
          </button>
        )}
      </div>

      {success ? (
        /* Success Screen */
        <div className={`${isModal ? "overflow-y-auto" : ""} p-5 sm:p-6 text-center space-y-4`}>
          <CheckCircle className="mx-auto text-emerald-500" size={64} />
          <h3 className="text-xl font-bold text-slate-900 dark:text-white">অর্ডার সফল হয়েছে! 🎉</h3>
          <p className="text-slate-600 dark:text-slate-300">আপনার অর্ডার আইডি:</p>
          <div className="bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 rounded-xl py-3 px-6">
            <span className="text-2xl font-black text-blue-600 dark:text-blue-400">{success.orderId}</span>
          </div>
          <p className="text-slate-600 dark:text-slate-400 text-sm">
            মোট পরিশোধ (ডেলিভারিতে): <span className="text-emerald-600 dark:text-emerald-400 font-bold">৳{success.total.toLocaleString()}</span>
          </p>
          <div className="bg-blue-50 dark:bg-blue-950/40 border border-blue-100 dark:border-blue-800/60 rounded-xl p-4 text-sm text-slate-700 dark:text-slate-300 text-left">
            <p>✅ শীঘ্রই আমাদের টিম আপনার সাথে যোগাযোগ করবে।</p>
            <p className="mt-1">🎁 ১০০ মিলি বোতল জেল সাথে ফ্রি পেয়ে যাবেন।</p>
            <p className="mt-1">📦 ঢাকায় ১ দিন, ঢাকার বাইরে ২-৩ দিন।</p>
            <p className="mt-1">🔒 ১০০% গোপনীয় প্যাকেজিংয়ে ডেলিভারি করা হবে।</p>
          </div>
          <button
            type="button"
            onClick={isModal ? handleCloseAction : resetFormState}
            className="btn-gold w-full mt-2 cursor-pointer py-3.5"
          >
            ঠিক আছে
          </button>
        </div>
      ) : (
        /* Order Form */
        <form
          onSubmit={handleSubmit}
          className={isModal ? "flex flex-col flex-1 min-h-0 overflow-hidden" : "flex flex-col"}
        >
          {/* Form Body */}
          <div className={`${isModal ? "overflow-y-auto flex-1" : ""} px-4 sm:px-5 py-2 space-y-3.5`}>
            {/* 1. Name */}
            <div>
              <label className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 mb-1 block font-bold">
                আপনার নাম
              </label>
              <input
                className={`form-input !rounded-xl ${errors.customerName ? "error" : ""}`}
                name="customerName"
                value={form.customerName}
                onChange={handleChange}
                placeholder="পুরো নাম"
                autoComplete="name"
              />
              {errors.customerName && <p className="text-red-500 text-xs mt-1 font-medium">{errors.customerName}</p>}
            </div>

            {/* 2. Phone */}
            <div>
              <label className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 mb-1 block font-bold">
                মোবাইল নম্বর
              </label>
              <input
                className={`form-input !rounded-xl ${errors.phoneNumber ? "error" : ""}`}
                name="phoneNumber"
                value={form.phoneNumber}
                onChange={handleChange}
                placeholder="01XXXXXXXXX"
                type="tel"
                autoComplete="tel"
              />
              {errors.phoneNumber && <p className="text-red-500 text-xs mt-1 font-medium">{errors.phoneNumber}</p>}
            </div>

            {/* 3. Address */}
            <div>
              <label className="text-xs sm:text-sm text-slate-800 dark:text-slate-200 mb-1 block font-bold">
                সম্পূর্ণ ঠিকানা
              </label>
              <textarea
                className={`form-input !rounded-xl resize-none ${errors.address ? "error" : ""}`}
                name="address"
                value={form.address}
                onChange={handleChange}
                placeholder="আপনার সম্পূর্ণ ঠিকানা লিখুন"
                rows={2}
                autoComplete="street-address"
              />
              <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                শহর, থানা, গ্রাম/মহল্লা ও বাসার ঠিকানা দিন
              </p>
              {errors.address && <p className="text-red-500 text-xs mt-1 font-medium">{errors.address}</p>}
            </div>

            {/* 4. Size Selection (Stacked Radio Cards) */}
            <div className="space-y-2 pt-1">
              <label className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white block">
                সাইজ বাছাই করুন
              </label>

              <div className="space-y-2.5">
                {/* Card 1: 6.7 inch (950 BDT) */}
                <div
                  onClick={() => setSelectedVariant("6.7 inch")}
                  className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center gap-3 ${
                    selectedVariant === "6.7 inch"
                      ? "border-blue-600 bg-blue-50/40 dark:bg-blue-950/30 ring-1 ring-blue-500/30"
                      : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-blue-300"
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                      selectedVariant === "6.7 inch"
                        ? "border-blue-600"
                        : "border-slate-400 dark:border-slate-600"
                    }`}
                  >
                    {selectedVariant === "6.7 inch" && (
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                    )}
                  </div>

                  <div className="w-12 h-12 rounded-lg overflow-hidden relative bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0">
                    <Image
                      src="/order-form-product-images/6.7.jpeg"
                      alt="6.7 inch Magic Condom"
                      fill
                      className="object-cover"
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-slate-800 dark:text-slate-100 text-xs sm:text-sm leading-snug">
                      ৪.৫ - ৬ ইঞ্চি সাইজের জন্য - ৬.৭ ইঞ্চি
                    </p>
                    <p className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 mt-0.5">
                      সেভ ৳৬৫০
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-sm sm:text-base font-black text-blue-700 dark:text-blue-400">
                      ৳৯৫০
                    </p>
                    <p className="text-[11px] text-slate-400 line-through">
                      ৳১,৬০০
                    </p>
                  </div>
                </div>

                {/* Card 2: 5.7 inch (1199 BDT) */}
                <div
                  onClick={() => setSelectedVariant("5.7 inch")}
                  className={`p-3 rounded-xl border transition-all cursor-pointer flex items-center gap-3 ${
                    selectedVariant === "5.7 inch"
                      ? "border-blue-600 bg-blue-50/40 dark:bg-blue-950/30 ring-1 ring-blue-500/30"
                      : "border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60 hover:border-blue-300"
                  }`}
                >
                  <div
                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                      selectedVariant === "5.7 inch"
                        ? "border-blue-600"
                        : "border-slate-400 dark:border-slate-600"
                    }`}
                  >
                    {selectedVariant === "5.7 inch" && (
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                    )}
                  </div>

                  <div className="w-12 h-12 rounded-lg overflow-hidden relative bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 shrink-0">
                    <Image
                      src="/order-form-product-images/5.7.jpeg"
                      alt="5.7 inch Magic Condom"
                      fill
                      className="object-cover"
                    />
                  </div>

                  <div className="flex-1 min-w-0">
                    <p className="font-bold text-slate-800 dark:text-slate-100 text-xs sm:text-sm leading-snug">
                      ২.৫ - ৪ ইঞ্চি সাইজের জন্য - ৫.৭ ইঞ্চি
                    </p>
                    <p className="text-[11px] font-semibold text-orange-600 dark:text-orange-400 mt-0.5">
                      সেভ ৳৬০১
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <p className="text-sm sm:text-base font-black text-blue-700 dark:text-blue-400">
                      ৳১,১৯৯
                    </p>
                    <p className="text-[11px] text-slate-400 line-through">
                      ৳১,৮০০
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* 5. Delivery & Free Gift Radio Buttons */}
            <div className="space-y-2 pt-1">
              <label className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white block">
                ডেলিভারি এরিয়া ও ফ্রি গিফট
              </label>

              <div className="space-y-2">
                {/* Free Delivery Radio Card */}
                <div className="px-3.5 py-2.5 rounded-xl border border-blue-600 bg-blue-50/40 dark:bg-blue-950/30 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-4 h-4 rounded-full border border-blue-600 flex items-center justify-center shrink-0">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                    </div>
                    <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                      ফ্রি ডেলিভারি
                    </span>
                  </div>
                  <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                    ৳০
                  </span>
                </div>

                {/* 100ml Gel Bottle Free Radio Card */}
                <div className="px-3.5 py-2.5 rounded-xl border border-blue-600 bg-blue-50/40 dark:bg-blue-950/30 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <div className="w-4 h-4 rounded-full border border-blue-600 flex items-center justify-center shrink-0">
                      <span className="w-2.5 h-2.5 rounded-full bg-blue-600" />
                    </div>
                    <span className="text-xs sm:text-sm font-bold text-slate-800 dark:text-slate-100">
                      ১০০ মিলি জেল বোতল ফ্রি
                    </span>
                  </div>
                  <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-white">
                    ৳০
                  </span>
                </div>
              </div>
            </div>

            {/* 6. Price Summary */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1.5 text-xs sm:text-sm">
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>প্রোডাক্ট</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  ৳{total.toLocaleString("bn-BD")}
                </span>
              </div>
              <div className="flex items-center justify-between text-slate-600 dark:text-slate-400">
                <span>ডেলিভারি চার্জ</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">৳০</span>
              </div>
              <div className="flex items-center justify-between pt-1.5 border-t border-slate-100 dark:border-slate-800/80 text-sm sm:text-base font-black text-slate-900 dark:text-white">
                <span>মোট</span>
                <span className="text-blue-700 dark:text-blue-400">
                  ৳{total.toLocaleString("bn-BD")}
                </span>
              </div>
            </div>
          </div>

          {/* Bottom Submit Button */}
          <div className="p-4 sm:px-5 sm:pb-5 pt-2 bg-white dark:bg-slate-900 shrink-0 space-y-2">
            {serverError && (
              <div className="flex items-center gap-2 bg-red-500/10 border border-red-500/20 rounded-xl p-2.5">
                <AlertCircle size={16} className="text-red-500 flex-shrink-0" />
                <p className="text-red-500 text-xs font-medium">{serverError}</p>
              </div>
            )}

            <button
              type="submit"
              disabled={isCreating}
              className="w-full py-3.5 px-4 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm sm:text-base font-black flex items-center justify-center gap-2 disabled:opacity-60 disabled:cursor-not-allowed cursor-pointer shadow-lg shadow-blue-600/25 active:scale-[0.99] transition-all"
            >
              {isCreating ? (
                <><Loader2 size={18} className="animate-spin" /> অর্ডার পাঠানো হচ্ছে...</>
              ) : (
                <>অর্ডার কনফার্ম করুন (ক্যাশ অন ডেলিভারি)</>
              )}
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
