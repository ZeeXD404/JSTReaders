import React, { useEffect, useMemo, useState } from 'react';
import {
  QrCode,
  ArrowLeft,
  CheckCircle2,
  Clock,
  XCircle,
  Download,
  Sparkles,
  ShieldCheck,
  Send,
  Search,
  Crown,
  Gift
} from 'lucide-react';
import {
  AnimatedFrameId,
  DC_FRAME_CATEGORIES,
  DcCategoryKey,
  FRAME_PRICE_IDR,
  PROFILE_FRAMES_CATALOG,
  PaidFrameId,
  ProfileFrameCatalogItem,
  QRIS_MERCHANT_IMAGE_PATH,
  VIP_BUNDLE_ITEM_ID,
  VIP_BUNDLE_PRICE_IDR,
  VIP_BUNDLE_TRIAL_DAYS,
  VIP_CHIBI_FRAME_IDS,
  VIP_FRAME_PRICE_IDR,
  VIP_TRIAL_DAYS,
  getFrameCatalogItem,
  isVipChibiFrameId
} from '../../shared/cultivationSystem';
import { SYSTEM_VIP_BADGE } from '../../shared/achievementBadges';
import {
  FrameOrderItemId,
  FrameOrderRecord,
  PublicProfile,
  createQrisFrameOrder,
  formatFriendlyError,
  getFrameRemainingDays,
  isFrameUnlockedForProfile,
  reviewQrisFrameOrder,
  subscribeAllFrameOrdersAdmin,
  subscribeMyFrameOrders,
  updateMyCosmeticProfile
} from '../../services/communityService';
import LuxuryAvatarFrame from './LuxuryAvatarFrame';
import AchievementBadgeSvg from './AchievementBadgeSvg';

interface FrameStoreQrisPanelProps {
  myProfile: PublicProfile;
  isVerifiedAdmin?: boolean;
  preselectedFrameId?: PaidFrameId | null;
  onClearPreselected?: () => void;
}

function formatRupiah(amount: number): string {
  return `Rp ${amount.toLocaleString('id-ID')}`;
}

export default function FrameStoreQrisPanel({
  myProfile,
  isVerifiedAdmin = false,
  preselectedFrameId,
  onClearPreselected
}: FrameStoreQrisPanelProps) {
  const paidFrames = useMemo(
    () =>
      PROFILE_FRAMES_CATALOG.filter(
        (f): f is ProfileFrameCatalogItem & { id: PaidFrameId } =>
          !f.exclusiveOwner && f.id !== 'none'
      ),
    []
  );

  const [selectedCategory, setSelectedCategory] = useState<'all' | DcCategoryKey>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [checkoutItemId, setCheckoutItemId] = useState<FrameOrderItemId | null>(
    preselectedFrameId || null
  );
  const [payerAccountName, setPayerAccountName] = useState('');
  const [txReference, setTxReference] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [equippingId, setEquippingId] = useState<AnimatedFrameId | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);
  const [lastCreatedOrder, setLastCreatedOrder] = useState<FrameOrderRecord | null>(null);
  const [myOrders, setMyOrders] = useState<FrameOrderRecord[]>([]);
  const [adminOrders, setAdminOrders] = useState<FrameOrderRecord[]>([]);
  const [adminNotesByOrder, setAdminNotesByOrder] = useState<Record<string, string>>({});
  const [reviewingOrderId, setReviewingOrderId] = useState<string | null>(null);

  useEffect(() => {
    if (preselectedFrameId) {
      setCheckoutItemId(preselectedFrameId);
      setLastCreatedOrder(null);
      setActionError(null);
    }
  }, [preselectedFrameId]);

  useEffect(() => {
    const unsub = subscribeMyFrameOrders(myProfile.uid, setMyOrders);
    return () => unsub();
  }, [myProfile.uid]);

  // Strictly Admin-only QRIS order subscription (invisible to moderators & members)
  useEffect(() => {
    if (!isVerifiedAdmin) {
      setAdminOrders([]);
      return;
    }
    const unsub = subscribeAllFrameOrdersAdmin(setAdminOrders);
    return () => unsub();
  }, [isVerifiedAdmin]);

  const filteredFrames = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return paidFrames.filter((frame) => {
      if (selectedCategory !== 'all' && frame.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        frame.name.toLowerCase().includes(q) ||
        frame.categoryLabel.toLowerCase().includes(q)
      );
    });
  }, [paidFrames, selectedCategory, searchQuery]);

  const isBundleCheckout = checkoutItemId === VIP_BUNDLE_ITEM_ID;
  const checkoutFrame =
    checkoutItemId && !isBundleCheckout
      ? paidFrames.find((f) => f.id === checkoutItemId) || null
      : null;
  const checkoutAmountIdr = isBundleCheckout
    ? VIP_BUNDLE_PRICE_IDR
    : checkoutFrame && isVipChibiFrameId(checkoutFrame.id)
      ? VIP_FRAME_PRICE_IDR
      : FRAME_PRICE_IDR;

  const handleEquipFrame = async (frameId: AnimatedFrameId) => {
    setActionError(null);
    setEquippingId(frameId);
    try {
      await updateMyCosmeticProfile(
        myProfile.uid,
        myProfile,
        {
          username: myProfile.username,
          bio: myProfile.bio,
          avatarUrl: myProfile.avatarUrl,
          bannerUrl: myProfile.bannerUrl,
          equippedFrame: frameId
        },
        isVerifiedAdmin
      );
    } catch (err: any) {
      setActionError(formatFriendlyError(err, 'Gagal memasang bingkai.'));
    } finally {
      setEquippingId(null);
    }
  };

  const existingPendingForCheckout = checkoutItemId
    ? myOrders.find((o) => o.frameId === checkoutItemId && o.status === 'pending') || null
    : null;

  const handleSubmitQrisOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutItemId) return;
    if (existingPendingForCheckout) {
      setActionError(
        `Pesanan ini (${existingPendingForCheckout.paymentCode}) masih menunggu verifikasi admin.`
      );
      return;
    }
    setActionError(null);
    setSubmitting(true);
    try {
      const order = await createQrisFrameOrder({
        profile: myProfile,
        frameId: checkoutItemId,
        payerAccountName,
        txReference
      });
      setLastCreatedOrder(order);
      setPayerAccountName('');
      setTxReference('');
    } catch (err: any) {
      setActionError(formatFriendlyError(err, 'Gagal mengirim konfirmasi pembayaran QRIS.'));
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminReview = async (order: FrameOrderRecord, approve: boolean) => {
    if (!isVerifiedAdmin) return;
    setActionError(null);
    setActionSuccess(null);
    setReviewingOrderId(order.id);
    try {
      const res = await reviewQrisFrameOrder({
        order,
        approve,
        adminNote: adminNotesByOrder[order.id],
        adminUid: myProfile.uid
      });
      if (approve && res.grantedFrameId) {
        const grantedMeta = getFrameCatalogItem(res.grantedFrameId);
        if (order.frameId === VIP_BUNDLE_ITEM_ID) {
          setActionSuccess(
            `Paket VIP 1 Bulan disetujui! ${order.buyerName} memperoleh bingkai acak "${grantedMeta?.name || res.grantedFrameId}" (30 hari) + Lencana VIP CHIBI.`
          );
        } else {
          setActionSuccess(
            `Pesanan "${order.frameName}" untuk ${order.buyerName} disetujui.`
          );
        }
      }
    } catch (err: any) {
      setActionError(formatFriendlyError(err, 'Gagal memproses verifikasi pesanan QRIS.'));
    } finally {
      setReviewingOrderId(null);
    }
  };

  if (checkoutItemId && (isBundleCheckout || checkoutFrame)) {
    return (
      <div className="space-y-5 text-[#f2f3f5]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
          <button
            type="button"
            onClick={() => {
              setCheckoutItemId(null);
              setLastCreatedOrder(null);
              setActionError(null);
              onClearPreselected?.();
            }}
            className="min-h-[42px] px-4 py-2 border border-white/[0.08] bg-[#1e1f22] hover:bg-[#2b2d31] text-[#f2f3f5] text-xs font-semibold rounded-xl flex items-center gap-2 cursor-pointer"
          >
            <ArrowLeft className="size-4" />
            <span>Kembali ke Katalog Bingkai</span>
          </button>

          <div className="text-xs font-semibold text-[#6ee7a0] tabular-nums">
            Pembayaran QRIS · {formatRupiah(checkoutAmountIdr)}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          {/* QRIS Merchant Card — Crisp White Inner Pad for reliable camera scanning */}
          <div className="lg:col-span-5 bg-[#1e1f22] border border-white/[0.08] rounded-2xl p-5 space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-white/[0.06] pb-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-[#f2f3f5]">
                <QrCode className="size-4 text-[#5865f2]" />
                <span>QRIS Resmi Merchant</span>
              </div>
              <span className="text-xs font-bold text-[#6ee7a0] tabular-nums">
                {formatRupiah(checkoutAmountIdr)}
              </span>
            </div>

            <div className="bg-white p-3.5 rounded-xl max-w-[300px] mx-auto shadow-md">
              <img
                src={QRIS_MERCHANT_IMAGE_PATH}
                alt="QRIS WINTERR STORE NMID ID1026619248689"
                className="w-full h-auto object-contain select-none rounded-lg"
              />
            </div>

            <div className="text-center space-y-1 text-xs">
              <p className="text-[#f2f3f5] font-bold">WINTERR STORE</p>
              <p className="text-[#949ba4]">
                NMID: ID1026619248689 · GoPay / BCA / Mandiri / BNI / BRI / E-Wallet
              </p>
            </div>

            <a
              href={QRIS_MERCHANT_IMAGE_PATH}
              download={`QRIS_WINTERR_STORE_JST_${checkoutAmountIdr}.png`}
              className="w-full min-h-[44px] px-4 py-2 border border-white/[0.08] bg-[#2b2d31] hover:bg-[#35373c] text-[#f2f3f5] text-xs font-semibold flex items-center justify-center gap-2 rounded-xl transition-colors"
            >
              <Download className="size-4" />
              <span>Simpan Gambar QRIS</span>
            </a>

            <div className="border-t border-white/[0.06] pt-3 space-y-1.5 text-xs text-[#b5bac1] leading-relaxed">
              <p>1. Pindai atau unggah gambar QRIS di atas melalui aplikasi e-wallet / mobile banking.</p>
              <p>
                2. Transfer sesuai nominal tepat <strong className="text-[#f2f3f5]">{formatRupiah(checkoutAmountIdr)}</strong>.
              </p>
              <p>3. Isi formulir konfirmasi di samping agar pesanan dapat segera diverifikasi.</p>
            </div>
          </div>

          {/* Order Confirmation Form */}
          <div className="lg:col-span-7 bg-[#1e1f22] border border-white/[0.08] rounded-2xl p-5 space-y-5">
            {isBundleCheckout ? (
              <div className="flex flex-col sm:flex-row sm:items-center gap-4 border-b border-white/[0.06] pb-4">
                <div className="p-3 rounded-2xl shrink-0 self-start bg-[#111214] border border-amber-400/30">
                  <LuxuryAvatarFrame
                    avatarUrl={myProfile.avatarUrl}
                    username={myProfile.username}
                    frameId={VIP_CHIBI_FRAME_IDS[0]}
                    size="lg"
                    isDaoSovereign={myProfile.isDaoSovereign}
                  />
                </div>
                <div className="space-y-2 min-w-0">
                  <div className="text-[11px] font-bold text-amber-300 uppercase tracking-wider">
                    Bundle VIP · {VIP_BUNDLE_TRIAL_DAYS} Hari + Lencana Eksklusif
                  </div>
                  <h3 className="text-lg font-bold text-[#f2f3f5]">
                    Paket VIP 1 Bulan (Acak + Badge VIP)
                  </h3>
                  <p className="text-xs text-[#b5bac1] leading-relaxed">
                    Mendapatkan 1 bingkai VIP Chibi Anime acak berdurasi {VIP_BUNDLE_TRIAL_DAYS} hari + bonus lencana pencapaian animasi VIP CHIBI permanen.
                  </p>
                  <AchievementBadgeSvg badge={SYSTEM_VIP_BADGE} variant="plaque" />
                </div>
              </div>
            ) : (
              checkoutFrame && (
                <div className="flex flex-col sm:flex-row sm:items-center gap-4 border-b border-white/[0.06] pb-4">
                  <div className="p-3 rounded-2xl shrink-0 self-start bg-[#111214] border border-white/[0.08]">
                    <LuxuryAvatarFrame
                      avatarUrl={myProfile.avatarUrl}
                      username={myProfile.username}
                      frameId={checkoutFrame.id}
                      size="lg"
                      isDaoSovereign={myProfile.isDaoSovereign}
                    />
                  </div>
                  <div className="space-y-1 min-w-0">
                    <div className="text-[11px] font-semibold text-[#949ba4]">
                      {checkoutFrame.rarityLabel}
                    </div>
                    <h3 className="text-lg font-bold text-[#f2f3f5]">{checkoutFrame.name}</h3>
                    <p className="text-xs text-[#b5bac1] leading-relaxed">{checkoutFrame.subtitle}</p>
                    {checkoutFrame.isVip && (
                      <div className="text-[11px] text-amber-300 font-semibold">
                        Aktif {VIP_TRIAL_DAYS} hari (Trial VIP · bukan permanen)
                      </div>
                    )}
                  </div>
                </div>
              )
            )}

            {actionError && (
              <div className="p-3 border border-[#da373c]/40 bg-[#da373c]/10 rounded-xl text-xs text-[#ff8b8e]">
                {actionError}
              </div>
            )}

            {lastCreatedOrder || existingPendingForCheckout ? (
              <div className="border border-[#23a55a]/35 bg-[#23a55a]/10 p-4 rounded-xl space-y-2.5">
                <div className="flex items-center gap-2 text-[#6ee7a0] font-semibold text-sm">
                  {lastCreatedOrder ? (
                    <CheckCircle2 className="size-5 shrink-0" />
                  ) : (
                    <Clock className="size-5 shrink-0 text-[#f0b232]" />
                  )}
                  <span>
                    {lastCreatedOrder
                      ? 'Konfirmasi Pembayaran QRIS Terkirim'
                      : 'Pesanan Sedang Menunggu Verifikasi'}
                  </span>
                </div>
                <div className="text-xs text-[#dbdee1] space-y-1">
                  <p>
                    Kode Pesanan:{' '}
                    <strong className="text-white font-mono">
                      {(lastCreatedOrder || existingPendingForCheckout)!.paymentCode}
                    </strong>
                  </p>
                  <p>Bingkai: {(lastCreatedOrder || existingPendingForCheckout)!.frameName}</p>
                  <p>
                    Nominal:{' '}
                    {formatRupiah((lastCreatedOrder || existingPendingForCheckout)!.amountIdr)}
                  </p>
                  <p>
                    Pengirim: {(lastCreatedOrder || existingPendingForCheckout)!.payerAccountName}
                  </p>
                  <p className="text-[#949ba4] pt-1">
                    Setelah pembayaran diverifikasi, bingkai langsung aktif otomatis di profil Anda.
                  </p>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmitQrisOrder} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-[#b5bac1] mb-1.5">
                    Nama Pengirim / Akun E-Wallet atau Bank
                  </label>
                  <input
                    type="text"
                    required
                    minLength={2}
                    maxLength={64}
                    value={payerAccountName}
                    onChange={(e) => setPayerAccountName(e.target.value)}
                    placeholder="Contoh: DANA - Budi Santoso / BCA - Raka"
                    className="w-full min-h-[44px] px-3.5 py-2 bg-[#111214] border border-white/[0.08] focus:border-[#5865f2] outline-none text-sm text-[#f2f3f5] placeholder:text-[#80848e] rounded-xl"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#b5bac1] mb-1.5">
                    Nomor Referensi / RRN Transaksi (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={64}
                    value={txReference}
                    onChange={(e) => setTxReference(e.target.value)}
                    placeholder="Contoh: 418920331992 atau jam transfer 19:42"
                    className="w-full min-h-[44px] px-3.5 py-2 bg-[#111214] border border-white/[0.08] focus:border-[#5865f2] outline-none text-sm text-[#f2f3f5] placeholder:text-[#80848e] rounded-xl"
                  />
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full min-h-[46px] px-5 py-3 bg-[#5865f2] hover:bg-[#4752c4] disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <Send className="size-4" />
                  <span>
                    {submitting
                      ? 'Mengirim Konfirmasi...'
                      : `Konfirmasi Sudah Bayar ${formatRupiah(checkoutAmountIdr)}`}
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5 text-[#f2f3f5]">
      <div className="border-b border-white/[0.07] pb-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h3 className="text-base sm:text-lg font-bold text-[#f2f3f5] flex items-center gap-2">
            <Sparkles className="size-5 text-[#f0b232]" />
            <span>Toko Bingkai &amp; VIP Chibi ({paidFrames.length} Item)</span>
          </h3>
          <p className="text-xs text-[#949ba4] mt-0.5">
            Bingkai animasi reguler Rp 15.000 permanen · Bingkai VIP Chibi Anime Rp 20.000 (Trial 50 Hari) · Bundle VIP 1 Bulan Rp 35.000.
          </p>
        </div>

        <div className="relative w-full sm:w-60 shrink-0">
          <Search className="size-4 text-[#80848e] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari nama bingkai..."
            className="w-full min-h-[40px] pl-9 pr-3 py-1.5 bg-[#1e1f22] border border-white/[0.08] focus:border-[#5865f2] rounded-xl text-xs text-[#f2f3f5] placeholder:text-[#80848e] outline-none"
          />
        </div>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`px-3 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            selectedCategory === 'all'
              ? 'bg-[#5865f2] text-white'
              : 'bg-[#1e1f22] border border-white/[0.07] text-[#b5bac1] hover:text-white'
          }`}
        >
          Semua ({paidFrames.length})
        </button>
        {DC_FRAME_CATEGORIES.map((cat) => (
          <button
            key={cat.key}
            type="button"
            onClick={() => setSelectedCategory(cat.key)}
            className={`px-3 py-2 text-xs font-semibold rounded-lg whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              selectedCategory === cat.key
                ? cat.key === 'vip_chibi'
                  ? 'bg-gradient-to-r from-pink-600 to-amber-500 text-white'
                  : 'bg-[#5865f2] text-white'
                : cat.key === 'vip_chibi'
                  ? 'bg-pink-500/15 border border-pink-400/35 text-pink-200 hover:bg-pink-500/25'
                  : 'bg-[#1e1f22] border border-white/[0.07] text-[#b5bac1] hover:text-white'
            }`}
          >
            {cat.key === 'vip_chibi' ? '★ VIP Chibi Anime (15)' : cat.label}
          </button>
        ))}
      </div>

      {/* Featured VIP 1 Month Bundle Card */}
      {(selectedCategory === 'all' || selectedCategory === 'vip_chibi') && (
        <div className="rounded-2xl bg-gradient-to-br from-[#281529] via-[#1f192d] to-[#1a1820] border border-pink-400/35 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4 shadow-xl">
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            <div className="p-2 rounded-2xl bg-black/40 border border-pink-400/30 shrink-0">
              <LuxuryAvatarFrame
                avatarUrl={myProfile.avatarUrl}
                username={myProfile.username}
                frameId={VIP_CHIBI_FRAME_IDS[0]}
                size="md"
                isDaoSovereign={myProfile.isDaoSovereign}
              />
            </div>
            <div className="space-y-1.5 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-400/20 border border-amber-400/40 text-amber-200 text-[10px] font-bold uppercase tracking-wider">
                  <Crown className="size-3" />
                  Bundle VIP 1 Bulan
                </span>
                <AchievementBadgeSvg badge={SYSTEM_VIP_BADGE} variant="compact" />
              </div>
              <h4 className="text-sm sm:text-base font-bold text-white">
                Paket VIP 1 Bulan — Bingkai Chibi Acak + Bonus Lencana Achievement VIP
              </h4>
              <p className="text-xs text-zinc-300 leading-relaxed">
                Otomatis membuka 1 bingkai VIP Chibi Anime acak (aktif {VIP_BUNDLE_TRIAL_DAYS} hari) beserta lencana animasi eksklusif <strong>VIP CHIBI</strong>. Bingkai VIP Chibi satuan juga tersedia seharga {formatRupiah(VIP_FRAME_PRICE_IDR)} (Trial {VIP_TRIAL_DAYS} Hari).
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setActionError(null);
              setLastCreatedOrder(null);
              setCheckoutItemId(VIP_BUNDLE_ITEM_ID);
            }}
            className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-pink-500 to-amber-500 hover:from-pink-400 hover:to-amber-400 text-zinc-950 text-xs font-extrabold flex items-center justify-center gap-2 cursor-pointer shrink-0 shadow-lg"
          >
            <Gift className="size-4" />
            <span>
              {myOrders.some((o) => o.frameId === VIP_BUNDLE_ITEM_ID && o.status === 'pending')
                ? 'Menunggu Verifikasi'
                : `Beli Paket VIP · ${formatRupiah(VIP_BUNDLE_PRICE_IDR)}`}
            </span>
          </button>
        </div>
      )}

      {actionError && (
        <div className="p-3 border border-[#da373c]/40 bg-[#da373c]/10 rounded-xl text-xs text-[#ff8b8e]">
          {actionError}
        </div>
      )}
      {actionSuccess && (
        <div className="p-3 border border-[#23a55a]/40 bg-[#23a55a]/10 rounded-xl text-xs text-[#6ee7a0]">
          {actionSuccess}
        </div>
      )}

      {/* Animated Frames Grid */}
      {filteredFrames.length === 0 ? (
        <div className="bg-[#1e1f22] border border-white/[0.07] rounded-2xl p-8 text-center text-xs text-[#80848e]">
          Tidak ada bingkai yang cocok dengan &ldquo;{searchQuery}&rdquo;.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
          {filteredFrames.map((frame) => {
            const isUnlocked = isFrameUnlockedForProfile(myProfile, frame.id, Date.now(), isVerifiedAdmin);
            const remainingDays = getFrameRemainingDays(myProfile, frame.id);
            const isEquipped = myProfile.equippedFrame === frame.id;
            const pendingOrder = myOrders.find(
              (o) => o.frameId === frame.id && o.status === 'pending'
            );

            return (
              <div
                key={frame.id}
                className={`bg-[#1e1f22] border rounded-2xl p-3.5 sm:p-4 flex flex-col justify-between gap-3 transition-colors ${
                  frame.isVip
                    ? 'border-pink-400/30 hover:border-pink-400/55 bg-gradient-to-b from-[#231926] to-[#1b1c22]'
                    : 'border-white/[0.07] hover:border-white/[0.16]'
                }`}
              >
                <div className="flex flex-col items-center text-center gap-2.5">
                  <div className={`rounded-2xl bg-[#111214] border border-white/[0.06] relative ${frame.isVip ? 'pl-3 pr-6 py-3' : 'p-2.5 sm:p-3'}`}>
                    <LuxuryAvatarFrame
                      avatarUrl={myProfile.avatarUrl}
                      username={myProfile.username}
                      frameId={frame.id}
                      size="md"
                      isDaoSovereign={myProfile.isDaoSovereign}
                    />
                    {frame.isVip && (
                      <span className="absolute -top-2 -right-2 px-1.5 py-0.5 rounded-full bg-gradient-to-r from-pink-500 to-amber-400 text-zinc-950 text-[9px] font-extrabold uppercase shadow">
                        VIP
                      </span>
                    )}
                  </div>
                  <div className="space-y-0.5 min-w-0 w-full">
                    <div className={`text-[10px] font-medium truncate ${frame.isVip ? 'text-pink-300' : 'text-[#80848e]'}`}>
                      {frame.rarityLabel}
                    </div>
                    <h4 className="text-xs sm:text-sm font-bold text-[#f2f3f5] truncate">
                      {frame.name}
                    </h4>
                    {isUnlocked && remainingDays !== null && remainingDays > 0 && !isVerifiedAdmin && (
                      <div className="text-[10px] font-semibold text-amber-300 tabular-nums">
                        Aktif · Sisa {remainingDays} hari
                      </div>
                    )}
                  </div>
                </div>

                {isUnlocked ? (
                  <button
                    type="button"
                    disabled={isEquipped || equippingId === frame.id}
                    onClick={() => void handleEquipFrame(frame.id)}
                    className={`w-full min-h-[40px] px-2.5 py-2 text-xs font-semibold rounded-xl transition-colors cursor-pointer ${
                      isEquipped
                        ? 'bg-[#23a55a]/15 border border-[#23a55a]/35 text-[#6ee7a0] cursor-default'
                        : 'bg-[#5865f2] text-white hover:bg-[#4752c4]'
                    }`}
                  >
                    {isEquipped
                      ? 'Dipakai'
                      : equippingId === frame.id
                        ? 'Memasang...'
                        : 'Pasang'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setActionError(null);
                      setLastCreatedOrder(null);
                      setCheckoutItemId(frame.id);
                    }}
                    className={`w-full min-h-[40px] px-2.5 py-2 text-[11px] sm:text-xs font-semibold rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
                      frame.isVip
                        ? 'bg-pink-600/25 hover:bg-pink-500 text-pink-100 border border-pink-400/35'
                        : 'bg-[#2b2d31] hover:bg-[#5865f2] text-[#f2f3f5]'
                    }`}
                  >
                    <QrCode className="size-3.5 shrink-0" />
                    <span className="truncate">
                      {pendingOrder ? 'Menunggu' : formatRupiah(frame.priceIdr)}
                    </span>
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* User's QRIS Order History */}
      {myOrders.length > 0 && (
        <div className="bg-[#1e1f22] border border-white/[0.07] rounded-2xl p-4 space-y-3">
          <h4 className="text-xs font-bold text-[#f2f3f5] uppercase tracking-wider">
            Riwayat Pesanan QRIS Anda
          </h4>
          <div className="divide-y divide-white/[0.06]">
            {myOrders.map((ord) => (
              <div
                key={ord.id}
                className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
              >
                <div className="space-y-0.5">
                  <div className="text-[#f2f3f5] font-semibold">
                    {ord.frameName}{' '}
                    <span className="text-[#80848e] font-mono text-[11px]">({ord.paymentCode})</span>
                  </div>
                  <div className="text-[#b5bac1]">
                    Pengirim: {ord.payerAccountName}
                    {ord.txReference ? ` · Ref: ${ord.txReference}` : ''}
                  </div>
                  {ord.adminNote && <div className="text-[#949ba4]">Catatan: {ord.adminNote}</div>}
                </div>

                <div className="shrink-0 flex items-center gap-1.5 font-semibold">
                  {ord.status === 'approved' && (
                    <span className="text-[#23a55a] flex items-center gap-1">
                      <CheckCircle2 className="size-4" /> Terverifikasi
                    </span>
                  )}
                  {ord.status === 'pending' && (
                    <span className="text-[#f0b232] flex items-center gap-1">
                      <Clock className="size-4" /> Menunggu Verifikasi
                    </span>
                  )}
                  {ord.status === 'rejected' && (
                    <span className="text-[#ff8b8e] flex items-center gap-1">
                      <XCircle className="size-4" /> Ditolak
                    </span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* STRICTLY ADMIN-ONLY QRIS Verification Panel (invisible to moderators & members) */}
      {isVerifiedAdmin && (
        <div className="bg-[#1e1f22] border border-[#f0b232]/35 rounded-2xl p-5 space-y-4">
          <div className="flex items-center gap-2 border-b border-white/[0.07] pb-3">
            <ShieldCheck className="size-5 text-[#f0b232] shrink-0" />
            <div>
              <h4 className="text-sm font-bold text-[#f2f3f5]">
                Verifikasi Pembayaran QRIS — Khusus Admin
              </h4>
              <p className="text-xs text-[#949ba4]">
                Setujui pembayaran masuk di WINTERR STORE untuk membuka bingkai pembeli secara otomatis.
              </p>
            </div>
          </div>

          {adminOrders.length === 0 ? (
            <p className="text-xs text-[#80848e]">Belum ada pesanan bingkai QRIS masuk.</p>
          ) : (
            <div className="space-y-3">
              {adminOrders.map((ord) => (
                <div
                  key={ord.id}
                  className="bg-[#111214] border border-white/[0.06] p-4 rounded-xl space-y-3 text-xs"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <div className="text-[#f2f3f5] font-bold">
                        {ord.buyerName} · {ord.frameName} ({formatRupiah(ord.amountIdr)})
                      </div>
                      <div className="text-[#949ba4]">
                        Kode: {ord.paymentCode} · Pengirim: {ord.payerAccountName}
                        {ord.txReference ? ` · Ref: ${ord.txReference}` : ''}
                      </div>
                    </div>
                    <div className="font-bold uppercase">
                      {ord.status === 'pending' && <span className="text-[#f0b232]">PENDING</span>}
                      {ord.status === 'approved' && <span className="text-[#23a55a]">APPROVED</span>}
                      {ord.status === 'rejected' && <span className="text-[#ff8b8e]">REJECTED</span>}
                    </div>
                  </div>

                  {ord.status === 'pending' && (
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        maxLength={120}
                        value={adminNotesByOrder[ord.id] || ''}
                        onChange={(e) =>
                          setAdminNotesByOrder((prev) => ({ ...prev, [ord.id]: e.target.value }))
                        }
                        placeholder="Catatan verifikasi (opsional)"
                        className="flex-1 min-h-[42px] px-3 py-2 bg-[#1e1f22] border border-white/[0.08] text-[#f2f3f5] placeholder:text-[#80848e] rounded-lg outline-none focus:border-[#5865f2]"
                      />
                      <button
                        type="button"
                        disabled={reviewingOrderId === ord.id}
                        onClick={() => void handleAdminReview(ord, true)}
                        className="min-h-[42px] px-4 py-2 bg-[#23a55a] hover:bg-[#1f904e] text-white font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        Setujui &amp; Buka
                      </button>
                      <button
                        type="button"
                        disabled={reviewingOrderId === ord.id}
                        onClick={() => void handleAdminReview(ord, false)}
                        className="min-h-[42px] px-4 py-2 bg-[#da373c]/15 hover:bg-[#da373c]/25 border border-[#da373c]/35 text-[#ff8b8e] font-semibold rounded-lg cursor-pointer whitespace-nowrap"
                      >
                        Tolak
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
