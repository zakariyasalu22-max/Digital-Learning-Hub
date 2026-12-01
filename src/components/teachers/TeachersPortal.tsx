import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Ban,
  CalendarClock,
  CheckCircle2,
  Clock,
  FileCheck,
  Flag,
  Globe,
  Loader2,
  MessageSquare,
  Search,
  Send,
  ShieldCheck,
  Star,
  UserPlus,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { getT } from '../../data/translations';
import { db } from '../../firebase';
import { api } from '../../services/api';
import {
  ChatMessageDoc,
  ClassRequestDoc,
  ConnectionDoc,
  NotificationDoc,
  PublicProfileDoc,
  SafetyReportDoc,
  TeacherChatMessageDoc,
  TeacherProfileDoc,
  TeacherReviewDoc,
  TeacherVerificationDoc,
} from '../../types/hub';
import {
  CLASS_LEVEL_OPTIONS,
  FindTeachersWidget,
  SUBJECT_PRESETS,
  SYLLABUS_OPTIONS,
  TIMING_SLOT_OPTIONS,
} from './FindTeachersWidget';

const DAYS_OF_WEEK = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const PAGE_SIZE = 12;

async function compressPhotoToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 400;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas error'));
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.78));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Image load failed'));
    };
    img.src = url;
  });
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read file'));
    reader.readAsDataURL(file);
  });
}

function checkClientRateLimit(bucketKey: string, maxActions: number, windowMs: number): boolean {
  try {
    const now = Date.now();
    const raw = localStorage.getItem(bucketKey);
    const list: number[] = raw ? JSON.parse(raw) : [];
    const recent = list.filter((ts) => now - ts < windowMs);
    if (recent.length >= maxActions) return false;
    recent.push(now);
    localStorage.setItem(bucketKey, JSON.stringify(recent));
    return true;
  } catch {
    return true;
  }
}

interface TeachersPortalProps {
  initialRequestTeacher?: TeacherProfileDoc | null;
  onClearInitialRequestTeacher?: () => void;
}

export const TeachersPortal: React.FC<TeachersPortalProps> = ({
  initialRequestTeacher = null,
  onClearInitialRequestTeacher,
}) => {
  const { user, account, isSuspended, getIdToken } = useAuth();
  const t = getT('en');

  const [teachers, setTeachers] = useState<TeacherProfileDoc[]>([]);
  const [myTeacherProfile, setMyTeacherProfile] = useState<TeacherProfileDoc | null>(null);
  const [requests, setRequests] = useState<ClassRequestDoc[]>([]);
  const [blockedUids, setBlockedUids] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [banner, setBanner] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // My Connections (18+ Teacher/Peer Network)
  const [peerProfiles, setPeerProfiles] = useState<PublicProfileDoc[]>([]);
  const [connections, setConnections] = useState<ConnectionDoc[]>([]);
  const [activePeerConn, setActivePeerConn] = useState<ConnectionDoc | null>(null);
  const [peerChatMessages, setPeerChatMessages] = useState<ChatMessageDoc[]>([]);
  const [peerChatInput, setPeerChatInput] = useState('');

  // Modals / Drawers
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [requestTarget, setRequestTarget] = useState<TeacherProfileDoc | null>(null);
  const [reviewsTarget, setReviewsTarget] = useState<TeacherProfileDoc | null>(null);
  const [teacherReviews, setTeacherReviews] = useState<TeacherReviewDoc[]>([]);
  const [loadingReviews, setLoadingReviews] = useState(false);
  const [activeChatReq, setActiveChatReq] = useState<ClassRequestDoc | null>(null);
  const [chatMessages, setChatMessages] = useState<TeacherChatMessageDoc[]>([]);
  const [chatInput, setChatInput] = useState('');
  const [reportTarget, setReportTarget] = useState<{
    type: SafetyReportDoc['targetType'];
    id: string;
    label: string;
  } | null>(null);
  const [reportReason, setReportReason] = useState('');

  // Teacher Profile Form State
  const [tpName, setTpName] = useState(account?.fullName || '');
  const [tpHeadline, setTpHeadline] = useState('');
  const [tpPhoto, setTpPhoto] = useState('');
  const [tpSubjects, setTpSubjects] = useState<string[]>(['Mathematics']);
  const [tpCustomSubject, setTpCustomSubject] = useState('');
  const [tpClassesTaught, setTpClassesTaught] = useState<string[]>(['Class 10']);
  const [tpSyllabi, setTpSyllabi] = useState<string[]>(['CBSE', 'State']);
  const [tpLanguages, setTpLanguages] = useState('English, Malayalam');
  const [tpExpYears, setTpExpYears] = useState(1);
  const [tpExpSummary, setTpExpSummary] = useState('');
  const [tpQualifications, setTpQualifications] = useState('');
  const [tpClassType, setTpClassType] = useState<'one_to_one' | 'group' | 'both'>('one_to_one');
  const [tpDays, setTpDays] = useState<string[]>(['Mon', 'Wed', 'Fri']);
  const [tpTimingSlot, setTpTimingSlot] = useState<'Morning' | 'Afternoon' | 'Evening' | 'Weekend' | 'Flexible'>('Evening');
  const [tpTimeRange, setTpTimeRange] = useState('18:00 - 20:00');
  const [tpTimezone, setTpTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'
  );
  const [tpIsFree, setTpIsFree] = useState(true);
  const [tpFeeAmount, setTpFeeAmount] = useState('400');
  const [tpFeePeriod, setTpFeePeriod] = useState<'per_hour' | 'per_month'>('per_hour');
  const [verDocType, setVerDocType] = useState<'id_proof' | 'qualification'>('id_proof');
  const [verDocFile, setVerDocFile] = useState<{
    fileName: string;
    mimeType: TeacherVerificationDoc['mimeType'];
    dataUrl: string;
  } | null>(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // Class Request Form State
  const [reqMode, setReqMode] = useState<'adult_self' | 'child_via_parent'>('adult_self');
  const [reqLearnerName, setReqLearnerName] = useState(account?.fullName || '');
  const [reqSubject, setReqSubject] = useState('');
  const [reqPrefTime, setReqPrefTime] = useState('');
  const [reqMessage, setReqMessage] = useState('');
  const [sendingRequest, setSendingRequest] = useState(false);

  const loadData = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [approvedSnap, mySnap, sentReqSnap, recvReqSnap, blkSnap, profSnap, connASnap, connBSnap] = await Promise.all([
        getDocs(query(collection(db, 'teacherProfiles'), where('approvalStatus', '==', 'approved'), limit(80))),
        getDoc(doc(db, 'teacherProfiles', user.uid)),
        getDocs(query(collection(db, 'classRequests'), where('studentParentUid', '==', user.uid))),
        getDocs(query(collection(db, 'classRequests'), where('teacherUid', '==', user.uid))),
        getDocs(query(collection(db, 'userBlocks'), where('blockerUid', '==', user.uid))),
        getDocs(query(collection(db, 'profiles'), limit(40))),
        getDocs(query(collection(db, 'connections'), where('userA', '==', user.uid))),
        getDocs(query(collection(db, 'connections'), where('userB', '==', user.uid))),
      ]);

      setTeachers(approvedSnap.docs.map((d) => d.data() as TeacherProfileDoc));
      setPeerProfiles(profSnap.docs.map((d) => d.data() as PublicProfileDoc));

      const connMap = new Map<string, ConnectionDoc>();
      [...connASnap.docs, ...connBSnap.docs].forEach((d) => {
        const c = d.data() as ConnectionDoc;
        connMap.set(c.connId, c);
      });
      setConnections(Array.from(connMap.values()));

      if (mySnap.exists()) {
        const mine = mySnap.data() as TeacherProfileDoc;
        setMyTeacherProfile(mine);
        setTpName(mine.fullName);
        setTpHeadline(mine.headline);
        setTpPhoto(mine.photoDataUrl || '');
        setTpSubjects(mine.subjects.length ? mine.subjects : ['Mathematics']);
        setTpClassesTaught(mine.classesTaught?.length ? mine.classesTaught : ['Class 10']);
        setTpSyllabi(mine.syllabi?.length ? mine.syllabi : ['CBSE']);
        setTpLanguages(mine.languagesTaught.join(', '));
        setTpExpYears(mine.experienceYears);
        setTpExpSummary(mine.experienceSummary);
        setTpQualifications(mine.qualifications.join(', '));
        setTpClassType(mine.classType);
        setTpDays(mine.availableDays);
        setTpTimingSlot(mine.timingSlot || 'Flexible');
        setTpTimeRange(mine.availableTimeRange);
        setTpTimezone(mine.timezone);
        setTpIsFree(mine.isFree);
        if (typeof mine.feeAmount === 'number' && mine.feeAmount > 0) {
          setTpFeeAmount(String(mine.feeAmount));
        }
        if (mine.feePeriod) {
          setTpFeePeriod(mine.feePeriod);
        }
      } else {
        setMyTeacherProfile(null);
      }

      const reqMap = new Map<string, ClassRequestDoc>();
      [...sentReqSnap.docs, ...recvReqSnap.docs].forEach((d) => {
        const r = d.data() as ClassRequestDoc;
        reqMap.set(r.reqId, r);
      });
      setRequests(
        Array.from(reqMap.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      );

      setBlockedUids(
        new Set(blkSnap.docs.map((d) => (d.data() as { blockedUid: string }).blockedUid))
      );
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to load Teacher Connect directory.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, [user?.uid]);

  useEffect(() => {
    if (initialRequestTeacher) {
      setRequestTarget(initialRequestTeacher);
      setReqSubject(initialRequestTeacher.subjects[0] || '');
      setReqPrefTime(`${initialRequestTeacher.availableDays[0] || 'Mon'} ${initialRequestTeacher.availableTimeRange}`);
      setReqLearnerName(account?.fullName || '');
      onClearInitialRequestTeacher?.();
    }
  }, [initialRequestTeacher, account?.fullName, onClearInitialRequestTeacher]);

  // Real-time accepted-only class chat messages listener
  useEffect(() => {
    if (!user || !activeChatReq || activeChatReq.status !== 'accepted') {
      setChatMessages([]);
      return;
    }
    let sent: TeacherChatMessageDoc[] = [];
    let recv: TeacherChatMessageDoc[] = [];
    const sync = () => {
      const map = new Map<string, TeacherChatMessageDoc>();
      [...sent, ...recv].forEach((m) => map.set(m.msgId, m));
      setChatMessages(
        Array.from(map.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      );
    };

    const msgsRef = collection(db, 'teacherChats', activeChatReq.reqId, 'messages');
    const u1 = onSnapshot(query(msgsRef, where('senderUid', '==', user.uid)), (snap) => {
      sent = snap.docs.map((d) => d.data() as TeacherChatMessageDoc);
      sync();
    });
    const u2 = onSnapshot(query(msgsRef, where('recipientUid', '==', user.uid)), (snap) => {
      recv = snap.docs.map((d) => d.data() as TeacherChatMessageDoc);
      sync();
    });

    return () => {
      u1();
      u2();
    };
  }, [user?.uid, activeChatReq?.reqId, activeChatReq?.status]);

  // Real-time My Connections peer chat listener
  useEffect(() => {
    if (!user || !activePeerConn || activePeerConn.status !== 'accepted') {
      setPeerChatMessages([]);
      return;
    }
    let sent: ChatMessageDoc[] = [];
    let recv: ChatMessageDoc[] = [];
    const merge = () => {
      const map = new Map<string, ChatMessageDoc>();
      [...sent, ...recv].forEach((m) => map.set(m.msgId, m));
      setPeerChatMessages(
        Array.from(map.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      );
    };
    const ref = collection(db, 'chats', activePeerConn.connId, 'messages');
    const u1 = onSnapshot(query(ref, where('senderUid', '==', user.uid)), (snap) => {
      sent = snap.docs.map((d) => d.data() as ChatMessageDoc);
      merge();
    });
    const u2 = onSnapshot(query(ref, where('recipientUid', '==', user.uid)), (snap) => {
      recv = snap.docs.map((d) => d.data() as ChatMessageDoc);
      merge();
    });
    return () => {
      u1();
      u2();
    };
  }, [user?.uid, activePeerConn?.connId, activePeerConn?.status]);

  const openReviewsModal = async (tc: TeacherProfileDoc) => {
    setReviewsTarget(tc);
    setLoadingReviews(true);
    try {
      const snap = await getDocs(
        query(collection(db, 'teacherReviews'), where('teacherUid', '==', tc.uid))
      );
      setTeacherReviews(
        snap.docs
          .map((d) => d.data() as TeacherReviewDoc)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
    } catch {
      setTeacherReviews([]);
    } finally {
      setLoadingReviews(false);
    }
  };

  const handleSaveTeacherProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !account) return;
    if (!account.is18Plus) {
      setBanner({ type: 'err', text: 'Teachers must be 18+ account holders.' });
      return;
    }
    if (isSuspended) {
      setBanner({ type: 'err', text: 'Your account is currently suspended.' });
      return;
    }

    const subjects = tpSubjects.map((s) => s.trim()).filter(Boolean).slice(0, 20);
    const classesTaught = tpClassesTaught.map((c) => c.trim()).filter(Boolean).slice(0, 20);
    const syllabi = tpSyllabi.map((s) => s.trim()).filter(Boolean).slice(0, 10);
    const languagesTaught = tpLanguages
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 10);
    const qualifications = tpQualifications
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 15);

    if (
      tpName.trim().length < 2 ||
      tpHeadline.trim().length < 3 ||
      subjects.length === 0 ||
      classesTaught.length === 0 ||
      syllabi.length === 0 ||
      languagesTaught.length === 0 ||
      tpDays.length === 0 ||
      tpExpSummary.trim().length < 5
    ) {
      setBanner({
        type: 'err',
        text: 'Please fill name, headline, subjects, classes taught, syllabus, languages, available days, and a 5+ character experience summary.',
      });
      return;
    }

    const parsedFee = tpIsFree ? 0 : Math.max(0, Math.min(100000, Math.round(Number(tpFeeAmount) || 0)));
    if (!tpIsFree && parsedFee <= 0) {
      setBanner({ type: 'err', text: 'Enter a valid fee amount in ₹ or select Free.' });
      return;
    }
    const feeText = tpIsFree
      ? 'Free'
      : `₹${parsedFee}/${tpFeePeriod === 'per_month' ? 'month' : 'hour'}`;

    setSavingProfile(true);
    setBanner(null);
    try {
      const token = await getIdToken();
      if (!token) throw new Error('Authentication token unavailable.');

      const combinedText = `${tpName} | ${tpHeadline} | ${subjects.join(', ')} | ${classesTaught.join(', ')} | ${tpExpSummary} | ${qualifications.join(', ')} | ${feeText}`;
      const screen = await api.screenSafety(token, {
        contentType: 'teacher_profile',
        text: combinedText,
      });
      if (!screen.safe) {
        setBanner({ type: 'err', text: `Safety review blocked profile text: ${screen.reason}` });
        setSavingProfile(false);
        return;
      }

      const now = new Date().toISOString();
      const sameList = (a: string[] = [], b: string[] = []) =>
        JSON.stringify([...a].map((x) => x.trim()).sort()) ===
        JSON.stringify([...b].map((x) => x.trim()).sort());

      const needsReapproval = myTeacherProfile
        ? !sameList(subjects, myTeacherProfile.subjects) ||
          !sameList(classesTaught, myTeacherProfile.classesTaught || []) ||
          !sameList(syllabi, myTeacherProfile.syllabi || []) ||
          !sameList(qualifications, myTeacherProfile.qualifications)
        : true;

      const nextApprovalStatus = needsReapproval
        ? 'pending'
        : myTeacherProfile?.approvalStatus || 'pending';

      const feePeriodValue = tpIsFree ? myTeacherProfile?.feePeriod : tpFeePeriod;

      const payload: TeacherProfileDoc = {
        uid: user.uid,
        fullName: tpName.trim().slice(0, 80),
        headline: tpHeadline.trim().slice(0, 140),
        ...(tpPhoto ? { photoDataUrl: tpPhoto } : {}),
        subjects,
        classesTaught,
        syllabi,
        languagesTaught,
        experienceYears: Math.max(0, Math.min(70, Math.round(Number(tpExpYears) || 0))),
        experienceSummary: tpExpSummary.trim().slice(0, 1000),
        qualifications,
        qualificationsVerificationStatus:
          myTeacherProfile?.qualificationsVerificationStatus || 'self_declared',
        classType: tpClassType,
        availableDays: tpDays.slice(0, 7),
        availableTimeRange: tpTimeRange.trim().slice(0, 60) || '18:00 - 20:00',
        timingSlot: tpTimingSlot,
        timezone: tpTimezone.trim().slice(0, 60) || 'Asia/Kolkata',
        feeDisplay: feeText.slice(0, 60),
        feeAmount: parsedFee,
        ...(feePeriodValue ? { feePeriod: feePeriodValue } : {}),
        isFree: tpIsFree,
        approvalStatus: nextApprovalStatus,
        verifiedBadge: myTeacherProfile?.verifiedBadge ?? false,
        ratingAverage: myTeacherProfile?.ratingAverage ?? 0,
        ratingCount: myTeacherProfile?.ratingCount ?? 0,
        createdAt: myTeacherProfile?.createdAt || now,
        updatedAt: now,
      };

      if (myTeacherProfile) {
        await updateDoc(doc(db, 'teacherProfiles', user.uid), {
          fullName: payload.fullName,
          headline: payload.headline,
          ...(tpPhoto ? { photoDataUrl: tpPhoto } : {}),
          subjects: payload.subjects,
          classesTaught: payload.classesTaught,
          syllabi: payload.syllabi,
          languagesTaught: payload.languagesTaught,
          experienceYears: payload.experienceYears,
          experienceSummary: payload.experienceSummary,
          qualifications: payload.qualifications,
          classType: payload.classType,
          availableDays: payload.availableDays,
          availableTimeRange: payload.availableTimeRange,
          timingSlot: payload.timingSlot,
          timezone: payload.timezone,
          feeDisplay: payload.feeDisplay,
          feeAmount: payload.feeAmount,
          ...(feePeriodValue ? { feePeriod: feePeriodValue } : {}),
          isFree: payload.isFree,
          approvalStatus: nextApprovalStatus,
          updatedAt: now,
        });
      } else {
        await setDoc(doc(db, 'teacherProfiles', user.uid), payload);
      }

      if (verDocFile) {
        const verDoc: TeacherVerificationDoc = {
          uid: user.uid,
          docType: verDocType,
          fileName: verDocFile.fileName.slice(0, 120),
          mimeType: verDocFile.mimeType,
          dataUrl: verDocFile.dataUrl,
          submittedAt: now,
        };
        await setDoc(doc(db, 'teacherVerifications', user.uid), verDoc);
      }

      setShowProfileModal(false);
      setVerDocFile(null);
      setBanner({
        type: 'ok',
        text: needsReapproval
          ? 'Teacher profile saved — Pending approval by admin.'
          : 'Teacher profile updated.',
      });
      await loadData();
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Failed to save teacher profile.',
      });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSendClassRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !account || !requestTarget) return;
    if (!account.is18Plus) {
      setBanner({
        type: 'err',
        text: 'Only 18+ account holders (adults or parents/guardians) can send class requests.',
      });
      return;
    }
    if (isSuspended) return;

    if (!checkClientRateLimit(`dlh_treq_rl_${user.uid}`, 6, 10 * 60 * 1000)) {
      setBanner({ type: 'err', text: t.common.rateLimitError });
      return;
    }

    if (reqSubject.trim().length < 2 || reqPrefTime.trim().length < 2 || reqMessage.trim().length < 4) {
      setBanner({ type: 'err', text: 'Please enter subject, preferred time, and a short message.' });
      return;
    }

    setSendingRequest(true);
    try {
      const token = await getIdToken();
      if (!token) throw new Error('Missing auth token.');
      const screen = await api.screenSafety(token, {
        contentType: 'class_request',
        text: `${reqSubject} | ${reqPrefTime} | ${reqMessage}`,
      });
      if (!screen.safe) {
        setBanner({ type: 'err', text: `Request blocked by safety filter: ${screen.reason}` });
        setSendingRequest(false);
        return;
      }

      const now = new Date().toISOString();
      const reqId = `treq_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      const reqDoc: ClassRequestDoc = {
        reqId,
        teacherUid: requestTarget.uid,
        teacherName: requestTarget.fullName,
        studentParentUid: user.uid,
        requesterName: account.fullName,
        bookerMode: reqMode,
        learnerName: (reqMode === 'child_via_parent' ? reqLearnerName : account.fullName).trim().slice(0, 80) || account.fullName,
        learnerAgeGroup: reqMode === 'child_via_parent' ? 'under_18_parent_managed' : '18_plus',
        subject: reqSubject.trim().slice(0, 80),
        preferredTime: reqPrefTime.trim().slice(0, 80),
        message: reqMessage.trim().slice(0, 600),
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'classRequests', reqId), reqDoc);

      const notifId = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const notif: NotificationDoc = {
        notifId,
        recipientUid: requestTarget.uid,
        actorUid: user.uid,
        type: 'class_request',
        title: `New class request: ${reqDoc.subject}`,
        body: `${reqDoc.requesterName} (${reqDoc.bookerMode === 'child_via_parent' ? 'Parent/Guardian' : '18+ Learner'}) requested a class.`,
        read: false,
        createdAt: now,
      };
      await setDoc(doc(db, 'notifications', notifId), notif).catch(() => {});

      setRequestTarget(null);
      setReqMessage('');
      setBanner({ type: 'ok', text: 'Class request sent! Chat opens once the teacher accepts.' });
      await loadData();
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not send class request.',
      });
    } finally {
      setSendingRequest(false);
    }
  };

  const handleRequestStatus = async (req: ClassRequestDoc, status: 'accepted' | 'declined' | 'cancelled') => {
    if (!user || !account) return;
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'classRequests', req.reqId), { status, updatedAt: now });

      if (status === 'accepted') {
        const notifId = `notif_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
        await setDoc(doc(db, 'notifications', notifId), {
          notifId,
          recipientUid: req.studentParentUid,
          actorUid: user.uid,
          type: 'class_accepted',
          title: `Class request accepted by ${req.teacherName}`,
          body: `You can now message ${req.teacherName} in Teacher Connect to finalize timing.`,
          read: false,
          createdAt: now,
        } satisfies NotificationDoc).catch(() => {});
      }

      setRequests((prev) =>
        prev.map((r) => (r.reqId === req.reqId ? { ...r, status, updatedAt: now } : r))
      );
      if (activeChatReq?.reqId === req.reqId && status !== 'accepted') {
        setActiveChatReq(null);
      }
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not update request.',
      });
    }
  };

  const handleSendChatMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !account || !activeChatReq || activeChatReq.status !== 'accepted' || isSuspended) return;
    const text = chatInput.trim();
    if (!text) return;

    if (!checkClientRateLimit(`dlh_tchat_rl_${user.uid}`, 15, 3 * 60 * 1000)) {
      setBanner({ type: 'err', text: t.common.rateLimitError });
      return;
    }

    const recipientUid =
      activeChatReq.teacherUid === user.uid
        ? activeChatReq.studentParentUid
        : activeChatReq.teacherUid;

    if (blockedUids.has(recipientUid)) {
      setBanner({ type: 'err', text: 'You have blocked this user.' });
      return;
    }

    try {
      const token = await getIdToken();
      if (!token) return;
      const screen = await api.screenSafety(token, { contentType: 'message', text });
      if (!screen.safe) {
        setBanner({ type: 'err', text: `Message blocked by safety filter: ${screen.reason}` });
        return;
      }

      const msgId = `tmsg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const msg: TeacherChatMessageDoc = {
        msgId,
        reqId: activeChatReq.reqId,
        senderUid: user.uid,
        senderName: account.fullName,
        recipientUid,
        text: text.slice(0, 1000),
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'teacherChats', activeChatReq.reqId, 'messages', msgId), msg);
      setChatInput('');
    } catch (err) {
      setBanner({
        type: 'err',
        text: err instanceof Error ? err.message : 'Could not send message.',
      });
    }
  };

  const handleBlockUser = async (targetUid: string) => {
    if (!user || targetUid === user.uid) return;
    try {
      const blockId = `${user.uid}_${targetUid}`;
      await setDoc(doc(db, 'userBlocks', blockId), {
        blockerUid: user.uid,
        blockedUid: targetUid,
        createdAt: new Date().toISOString(),
      });
      setBlockedUids((prev) => new Set(prev).add(targetUid));
      if (
        activeChatReq &&
        (activeChatReq.teacherUid === targetUid || activeChatReq.studentParentUid === targetUid)
      ) {
        setActiveChatReq(null);
      }
      setBanner({ type: 'ok', text: 'User blocked.' });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Block failed.' });
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !reportTarget || reportReason.trim().length < 4) return;
    try {
      const reportId = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const rep: SafetyReportDoc = {
        reportId,
        reporterUid: user.uid,
        targetType: reportTarget.type,
        targetId: reportTarget.id,
        reason: reportReason.trim().slice(0, 500),
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'safetyReports', reportId), rep);
      setReportTarget(null);
      setReportReason('');
      setBanner({ type: 'ok', text: 'Report submitted for admin review.' });
    } catch (err) {
      setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Report failed.' });
    }
  };

  return (
    <div className="space-y-6">
      {/* Safety & Child Protection Notices */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
        <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50/70 dark:bg-amber-950/30 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-amber-950 dark:text-amber-200 leading-relaxed">
            {t.teachers.safetyBanner}
          </p>
        </div>
        <div className="rounded-2xl border border-blue-200 dark:border-blue-900 bg-blue-50/70 dark:bg-blue-950/30 p-4 flex items-start gap-3">
          <ShieldCheck className="w-5 h-5 text-blue-800 dark:text-teal-300 shrink-0 mt-0.5" />
          <p className="text-xs sm:text-sm text-blue-950 dark:text-slate-200 leading-relaxed">
            {t.teachers.childSafetyNotice}
          </p>
        </div>
      </div>

      {!account?.is18Plus && (
        <div className="rounded-2xl border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 p-4 text-xs sm:text-sm text-red-800 dark:text-red-200">
          {t.auth.under18Notice}
        </div>
      )}

      {banner && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs sm:text-sm flex items-center justify-between gap-2 ${
            banner.type === 'ok'
              ? 'border-teal-200 dark:border-teal-900 bg-teal-50 dark:bg-teal-950/30 text-teal-800 dark:text-teal-200'
              : 'border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-red-800 dark:text-red-200'
          }`}
        >
          <span>{banner.text}</span>
          <button type="button" onClick={() => setBanner(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Header Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
        <div>
          <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            {t.teachers.sectionTitle}
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {t.teachers.sectionSubtitle}
            {myTeacherProfile && (
              <>
                {' '}· My profile status:{' '}
                <span className="font-semibold text-blue-900 dark:text-teal-300">
                  {myTeacherProfile.approvalStatus === 'pending'
                    ? t.teachers.pendingApproval
                    : myTeacherProfile.approvalStatus}
                  {myTeacherProfile.verifiedBadge ? ' (Verified)' : ''}
                </span>
              </>
            )}
          </p>
        </div>

        <button
          type="button"
          disabled={!account?.is18Plus || isSuspended}
          onClick={() => setShowProfileModal(true)}
          className="inline-flex items-center gap-2 min-h-[42px] px-4 rounded-xl bg-blue-900 hover:bg-blue-800 disabled:opacity-40 text-white text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
        >
          <UserPlus className="w-4 h-4" />
          {t.teachers.applyTeacherBtn}
        </button>
      </div>

      {/* Public Find-a-Teacher Directory Widget */}
      <FindTeachersWidget
        teachers={teachers}
        loadingExternal={loading}
        blockedUids={blockedUids}
        currentUserUid={user?.uid}
        canRequest={Boolean(account?.is18Plus && !isSuspended)}
        onRequestTeacher={(tc) => {
          setRequestTarget(tc);
          setReqSubject(tc.subjects[0] || '');
          setReqPrefTime(`${tc.availableDays[0] || 'Mon'} ${tc.availableTimeRange}`);
          setReqLearnerName(account?.fullName || '');
        }}
        onOpenReviews={(tc) => void openReviewsModal(tc)}
        onReportTeacher={(tc) => setReportTarget({ type: 'teacher', id: tc.uid, label: tc.fullName })}
        onBlockTeacher={(uid) => void handleBlockUser(uid)}
      />

      {/* Class Requests & Accepted-Only Chat */}
      <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-blue-900 dark:text-teal-300" />
            {t.teachers.requestsTitle} ({requests.length})
          </h3>
        </div>

        {requests.length === 0 ? (
          <p className="text-xs text-slate-500">No class requests yet.</p>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-3">
              {requests.map((req) => {
                const isTeacherSide = req.teacherUid === user?.uid;
                const peerUid = isTeacherSide ? req.studentParentUid : req.teacherUid;
                return (
                  <div
                    key={req.reqId}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm text-slate-900 dark:text-white">
                        {req.subject}
                      </span>
                      <span className="font-mono font-semibold text-teal-700 dark:text-teal-300">
                        [{req.status}]
                      </span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">
                      {isTeacherSide
                        ? `From: ${req.requesterName} (${req.bookerMode === 'child_via_parent' ? `Parent for ${req.learnerName}` : 'Adult 18+'})`
                        : `Teacher: ${req.teacherName}`}
                    </div>
                    <div className="text-slate-500">
                      Preferred: {req.preferredTime}
                    </div>
                    <p className="text-slate-700 dark:text-slate-300">{req.message}</p>

                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {isTeacherSide && req.status === 'pending' && (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleRequestStatus(req, 'accepted')}
                            className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleRequestStatus(req, 'declined')}
                            className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-lg border border-red-300 text-red-700 font-semibold cursor-pointer"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            Decline
                          </button>
                        </>
                      )}

                      {req.status === 'accepted' && !blockedUids.has(peerUid) && (
                        <button
                          type="button"
                          onClick={() => setActiveChatReq(req)}
                          className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-lg bg-blue-900 text-white font-semibold cursor-pointer"
                        >
                          <MessageSquare className="w-3.5 h-3.5" />
                          Open Chat
                        </button>
                      )}

                      {(req.status === 'pending' || req.status === 'accepted') && (
                        <button
                          type="button"
                          onClick={() => void handleRequestStatus(req, 'cancelled')}
                          className="min-h-[34px] px-3 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                        >
                          Cancel
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Accepted-Only Chat Panel */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between min-h-[260px]">
              {activeChatReq && activeChatReq.status === 'accepted' ? (
                <>
                  <div className="space-y-1 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-bold text-sm">
                        {activeChatReq.teacherUid === user?.uid
                          ? `${activeChatReq.requesterName} (${activeChatReq.subject})`
                          : `${activeChatReq.teacherName} (${activeChatReq.subject})`}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setReportTarget({
                              type: 'teacher_message',
                              id: activeChatReq.reqId,
                              label: 'Teacher Chat Thread',
                            })
                          }
                          className="text-xs text-slate-500 hover:text-red-600 cursor-pointer"
                        >
                          Report
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            void handleBlockUser(
                              activeChatReq.teacherUid === user?.uid
                                ? activeChatReq.studentParentUid
                                : activeChatReq.teacherUid
                            )
                          }
                          className="text-xs text-slate-500 hover:text-red-600 cursor-pointer"
                        >
                          Block
                        </button>
                      </div>
                    </div>
                    {activeChatReq.bookerMode === 'child_via_parent' && (
                      <p className="text-[11px] text-blue-800 dark:text-teal-300">
                        Parent-managed chat for {activeChatReq.learnerName}. Direct teacher-child chat is disabled.
                      </p>
                    )}
                  </div>

                  <div className="flex-1 overflow-y-auto max-h-64 space-y-2 py-3">
                    {chatMessages.length === 0 ? (
                      <p className="text-xs text-slate-400 text-center py-6">
                        Chat unlocked. Discuss online class timing or curriculum here.
                      </p>
                    ) : (
                      chatMessages.map((m) => (
                        <div
                          key={m.msgId}
                          className={`max-w-[85%] rounded-xl px-3 py-2 text-xs ${
                            m.senderUid === user?.uid
                              ? 'ml-auto bg-blue-900 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          <div className="font-semibold opacity-80 text-[10px] mb-0.5">
                            {m.senderName}
                          </div>
                          <div>{m.text}</div>
                        </div>
                      ))
                    )}
                  </div>

                  <form onSubmit={handleSendChatMessage} className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <input
                      type="text"
                      value={chatInput}
                      onChange={(e) => setChatInput(e.target.value)}
                      placeholder="Write a message..."
                      className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={isSuspended}
                      className="min-h-[40px] px-4 rounded-xl bg-orange-600 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" />
                      Send
                    </button>
                  </form>
                </>
              ) : (
                <div className="m-auto text-center text-xs text-slate-400 space-y-1 py-8">
                  <MessageSquare className="w-6 h-6 mx-auto opacity-60" />
                  <p>Chat opens only after a class request is accepted.</p>
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* My Connections (18+ Peer Network & Accepted Chat) */}
      {user && account?.is18Plus && (
        <section className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                <Users className="w-4 h-4 text-teal-700 dark:text-teal-300" />
                My Connections ({connections.filter((c) => c.status === 'accepted').length})
              </h3>
              <p className="text-xs text-slate-500">
                18+ teachers and adult learners can connect, accept/decline requests, disconnect, and chat once accepted.
              </p>
            </div>
          </div>

          {/* Pending Incoming Connection Requests */}
          {connections.filter((c) => c.status === 'pending' && c.requesterUid !== user.uid).length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold text-blue-900 dark:text-teal-300">Pending Requests</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {connections
                  .filter((c) => c.status === 'pending' && c.requesterUid !== user.uid)
                  .map((conn) => {
                    const peerName =
                      teachers.find((tc) => tc.uid === conn.requesterUid)?.fullName ||
                      peerProfiles.find((p) => p.uid === conn.requesterUid)?.fullName ||
                      'Member';
                    return (
                      <div
                        key={conn.connId}
                        className="rounded-xl border border-blue-200 dark:border-teal-800 bg-blue-50/40 dark:bg-teal-950/20 p-3 flex items-center justify-between gap-2 text-xs"
                      >
                        <span className="font-semibold">{peerName}</span>
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const now = new Date().toISOString();
                                await updateDoc(doc(db, 'connections', conn.connId), { status: 'accepted', updatedAt: now });
                                setConnections((prev) => prev.map((x) => (x.connId === conn.connId ? { ...x, status: 'accepted', updatedAt: now } : x)));
                              } catch (err) {
                                setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Could not accept connection.' });
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg bg-teal-600 text-white font-semibold cursor-pointer"
                          >
                            Accept
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                const now = new Date().toISOString();
                                await updateDoc(doc(db, 'connections', conn.connId), { status: 'rejected', updatedAt: now });
                                setConnections((prev) => prev.map((x) => (x.connId === conn.connId ? { ...x, status: 'rejected', updatedAt: now } : x)));
                              } catch (err) {
                                setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Could not decline connection.' });
                              }
                            }}
                            className="px-2.5 py-1 rounded-lg border border-slate-300 font-semibold cursor-pointer"
                          >
                            Decline
                          </button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
          )}

          {/* Accepted Connections & Chat */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2.5">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">Discover & Manage Connections</div>
              {(() => {
                const candidateMap = new Map<string, { uid: string; name: string; subtitle: string }>();
                teachers.forEach((tc) => {
                  if (tc.uid !== user.uid && !blockedUids.has(tc.uid)) {
                    candidateMap.set(tc.uid, { uid: tc.uid, name: tc.fullName, subtitle: tc.headline });
                  }
                });
                peerProfiles.forEach((p) => {
                  if (p.uid !== user.uid && !blockedUids.has(p.uid) && !candidateMap.has(p.uid)) {
                    candidateMap.set(p.uid, { uid: p.uid, name: p.fullName, subtitle: p.headline || 'Hub Member' });
                  }
                });
                const list = Array.from(candidateMap.values()).slice(0, 12);
                if (list.length === 0) {
                  return <p className="text-xs text-slate-500">No 18+ peers or teachers available to connect yet.</p>;
                }
                return list.map((peer) => {
                  const connId = [user.uid, peer.uid].sort().join('_');
                  const conn = connections.find((c) => c.connId === connId);
                  return (
                    <div
                      key={peer.uid}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white truncate">{peer.name}</div>
                        <div className="text-slate-500 truncate">{peer.subtitle}</div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!conn || conn.status === 'rejected' ? (
                          <button
                            type="button"
                            disabled={isSuspended}
                            onClick={async () => {
                              try {
                                const [userA, userB] = [user.uid, peer.uid].sort();
                                const now = new Date().toISOString();
                                const nextConn: ConnectionDoc = {
                                  connId,
                                  userA,
                                  userB,
                                  requesterUid: user.uid,
                                  status: 'pending',
                                  createdAt: now,
                                  updatedAt: now,
                                };
                                await setDoc(doc(db, 'connections', connId), nextConn);
                                setConnections((prev) => [...prev.filter((c) => c.connId !== connId), nextConn]);
                                setBanner({ type: 'ok', text: `Connection request sent to ${peer.name}.` });
                              } catch (err) {
                                setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Could not send connection request.' });
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg bg-blue-900 text-white font-semibold cursor-pointer"
                          >
                            Connect
                          </button>
                        ) : conn.status === 'pending' ? (
                          <span className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 font-semibold">
                            Pending
                          </span>
                        ) : (
                          <>
                            <button
                              type="button"
                              onClick={() => setActivePeerConn(conn)}
                              className="px-2.5 py-1.5 rounded-lg bg-blue-900 text-white font-semibold cursor-pointer"
                            >
                              Chat
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await deleteDoc(doc(db, 'connections', conn.connId));
                                  setConnections((prev) => prev.filter((c) => c.connId !== conn.connId));
                                  if (activePeerConn?.connId === conn.connId) setActivePeerConn(null);
                                } catch (err) {
                                  setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Could not disconnect.' });
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 font-semibold cursor-pointer"
                            >
                              Disconnect
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                });
              })()}
            </div>

            <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between min-h-[240px]">
              {activePeerConn && activePeerConn.status === 'accepted' ? (
                <>
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800 text-xs">
                    <span className="font-bold">
                      Connection Chat:{' '}
                      {(() => {
                        const peerUid = activePeerConn.userA === user.uid ? activePeerConn.userB : activePeerConn.userA;
                        return (
                          teachers.find((tc) => tc.uid === peerUid)?.fullName ||
                          peerProfiles.find((p) => p.uid === peerUid)?.fullName ||
                          'Connected Peer'
                        );
                      })()}
                    </span>
                    <button type="button" onClick={() => setActivePeerConn(null)} className="cursor-pointer">
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex-1 max-h-52 overflow-y-auto py-2 space-y-1.5">
                    {peerChatMessages.length === 0 ? (
                      <p className="text-xs text-slate-400">No messages yet. Say hello.</p>
                    ) : (
                      peerChatMessages.map((m) => (
                        <div
                          key={m.msgId}
                          className={`rounded-xl px-3 py-2 text-xs max-w-[85%] ${
                            m.senderUid === user.uid
                              ? 'ml-auto bg-blue-900 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {m.text}
                        </div>
                      ))
                    )}
                  </div>
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const text = peerChatInput.trim();
                      if (!text || isSuspended) return;
                      try {
                        const peerUid = activePeerConn.userA === user.uid ? activePeerConn.userB : activePeerConn.userA;
                        const token = await getIdToken();
                        if (token) {
                          const screen = await api.screenSafety(token, { contentType: 'message', text });
                          if (!screen.safe) {
                            setBanner({ type: 'err', text: `Message blocked: ${screen.reason}` });
                            return;
                          }
                        }
                        const msgId = `pm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
                        const msg: ChatMessageDoc = {
                          msgId,
                          senderUid: user.uid,
                          senderName: account.fullName,
                          recipientUid: peerUid,
                          text: text.slice(0, 1000),
                          createdAt: new Date().toISOString(),
                        };
                        await setDoc(doc(db, 'chats', activePeerConn.connId, 'messages', msgId), msg);
                        setPeerChatInput('');
                      } catch (err) {
                        setBanner({ type: 'err', text: err instanceof Error ? err.message : 'Could not send message.' });
                      }
                    }}
                    className="flex gap-2 pt-2 border-t border-slate-100 dark:border-slate-800"
                  >
                    <input
                      type="text"
                      value={peerChatInput}
                      onChange={(e) => setPeerChatInput(e.target.value)}
                      placeholder="Write a message..."
                      className="flex-1 min-h-[38px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                    />
                    <button
                      type="submit"
                      disabled={!peerChatInput.trim()}
                      className="min-h-[38px] px-4 rounded-xl bg-orange-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      Send
                    </button>
                  </form>
                </>
              ) : (
                <div className="m-auto text-center text-xs text-slate-400 py-8">
                  Select an accepted connection to chat or click Connect to send a peer request.
                </div>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Teacher Profile Registration / Edit Modal */}
      {showProfileModal && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveTeacherProfile}
            className="w-full max-w-xl rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 space-y-4 max-h-[90vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-lg">{t.teachers.applyTeacherBtn}</h3>
              <button type="button" onClick={() => setShowProfileModal(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="space-y-1">
                <span className="font-semibold">Full Name *</span>
                <input
                  required
                  value={tpName}
                  onChange={(e) => setTpName(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Headline *</span>
                <input
                  required
                  placeholder="e.g. Spoken English & Excel Coach"
                  value={tpHeadline}
                  onChange={(e) => setTpHeadline(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>

              <div className="sm:col-span-2 space-y-1.5">
                <span className="font-semibold block">Subjects Taught *</span>
                <div className="flex flex-wrap gap-1.5">
                  {SUBJECT_PRESETS.map((subj) => {
                    const active = tpSubjects.includes(subj);
                    return (
                      <button
                        key={subj}
                        type="button"
                        onClick={() =>
                          setTpSubjects((prev) =>
                            active ? prev.filter((x) => x !== subj) : [...prev, subj]
                          )
                        }
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                          active
                            ? 'bg-blue-900 text-white border-blue-900'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {subj}
                      </button>
                    );
                  })}
                  {tpSubjects
                    .filter((s) => !SUBJECT_PRESETS.includes(s))
                    .map((customSubj) => (
                      <button
                        key={customSubj}
                        type="button"
                        onClick={() => setTpSubjects((prev) => prev.filter((x) => x !== customSubj))}
                        className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold bg-blue-900 text-white border-blue-900 cursor-pointer"
                      >
                        {customSubj} ×
                      </button>
                    ))}
                </div>
                <div className="flex gap-2 pt-1">
                  <input
                    value={tpCustomSubject}
                    onChange={(e) => setTpCustomSubject(e.target.value)}
                    placeholder="Add custom subject..."
                    className="flex-1 min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = tpCustomSubject.trim();
                      if (val && !tpSubjects.includes(val)) {
                        setTpSubjects((prev) => [...prev, val]);
                      }
                      setTpCustomSubject('');
                    }}
                    className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                  >
                    Add
                  </button>
                </div>
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <span className="font-semibold block">Classes / Levels Taught *</span>
                <div className="flex flex-wrap gap-1.5">
                  {CLASS_LEVEL_OPTIONS.map((cls) => {
                    const active = tpClassesTaught.includes(cls);
                    return (
                      <button
                        key={cls}
                        type="button"
                        onClick={() =>
                          setTpClassesTaught((prev) =>
                            active ? prev.filter((x) => x !== cls) : [...prev, cls]
                          )
                        }
                        className={`px-2.5 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                          active
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {cls}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <span className="font-semibold block">Syllabi Supported *</span>
                <div className="flex flex-wrap gap-1.5">
                  {SYLLABUS_OPTIONS.map((sy) => {
                    const active = tpSyllabi.includes(sy);
                    return (
                      <button
                        key={sy}
                        type="button"
                        onClick={() =>
                          setTpSyllabi((prev) =>
                            active ? prev.filter((x) => x !== sy) : [...prev, sy]
                          )
                        }
                        className={`px-3 py-1 rounded-lg border text-xs font-semibold cursor-pointer ${
                          active
                            ? 'bg-blue-900 text-white border-blue-900'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {sy}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="space-y-1">
                <span className="font-semibold">Languages Taught *</span>
                <input
                  required
                  value={tpLanguages}
                  onChange={(e) => setTpLanguages(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Years of Experience</span>
                <input
                  type="number"
                  min={0}
                  max={70}
                  value={tpExpYears}
                  onChange={(e) => setTpExpYears(Number(e.target.value))}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold">Experience Summary *</span>
                <textarea
                  required
                  rows={3}
                  value={tpExpSummary}
                  onChange={(e) => setTpExpSummary(e.target.value)}
                  className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold">Qualifications (editing subjects/classes/syllabi/qualifications requires admin re-approval)</span>
                <input
                  placeholder="B.Tech CS, M.Sc Mathematics"
                  value={tpQualifications}
                  onChange={(e) => setTpQualifications(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Class Type</span>
                <select
                  value={tpClassType}
                  onChange={(e) => setTpClassType(e.target.value as 'one_to_one' | 'group' | 'both')}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  <option value="one_to_one">One-to-One</option>
                  <option value="group">Group</option>
                  <option value="both">Both 1-on-1 & Group</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Preferred Timing Slot *</span>
                <select
                  value={tpTimingSlot}
                  onChange={(e) =>
                    setTpTimingSlot(e.target.value as 'Morning' | 'Afternoon' | 'Evening' | 'Weekend' | 'Flexible')
                  }
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                >
                  {TIMING_SLOT_OPTIONS.map((slot) => (
                    <option key={slot} value={slot}>{slot}</option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="font-semibold">Available Time Range</span>
                <input
                  required
                  value={tpTimeRange}
                  onChange={(e) => setTpTimeRange(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>

              <div className="sm:col-span-2 space-y-1">
                <span className="font-semibold block">Available Days *</span>
                <div className="flex flex-wrap gap-1.5">
                  {DAYS_OF_WEEK.map((d) => {
                    const active = tpDays.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() =>
                          setTpDays((prev) =>
                            active ? prev.filter((x) => x !== d) : [...prev, d]
                          )
                        }
                        className={`px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                          active
                            ? 'bg-blue-900 text-white border-blue-900'
                            : 'border-slate-300 dark:border-slate-700'
                        }`}
                      >
                        {d}
                      </button>
                    );
                  })}
                </div>
              </div>

              <label className="space-y-1">
                <span className="font-semibold">Timezone</span>
                <input
                  required
                  value={tpTimezone}
                  onChange={(e) => setTpTimezone(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>

              <div className="space-y-1.5 sm:col-span-2">
                <div className="flex flex-wrap items-center gap-4">
                  <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                    <input
                      type="radio"
                      name="tpFeeMode"
                      checked={tpIsFree}
                      onChange={() => setTpIsFree(true)}
                    />
                    Free Classes
                  </label>
                  <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                    <input
                      type="radio"
                      name="tpFeeMode"
                      checked={!tpIsFree}
                      onChange={() => setTpIsFree(false)}
                    />
                    Paid (Informational)
                  </label>
                </div>
                {!tpIsFree && (
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={1}
                      max={100000}
                      placeholder="Amount in ₹ (e.g. 400)"
                      value={tpFeeAmount}
                      onChange={(e) => setTpFeeAmount(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    />
                    <select
                      value={tpFeePeriod}
                      onChange={(e) => setTpFeePeriod(e.target.value as 'per_hour' | 'per_month')}
                      className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                    >
                      <option value="per_hour">Per hour</option>
                      <option value="per_month">Per month</option>
                    </select>
                  </div>
                )}
              </div>

              <label className="space-y-1 sm:col-span-2">
                <span className="font-semibold">Profile Photo (optional)</span>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    try {
                      const dataUrl = await compressPhotoToDataUrl(f);
                      setTpPhoto(dataUrl);
                    } catch {
                      setBanner({ type: 'err', text: 'Could not read selected profile photo.' });
                    }
                  }}
                  className="block w-full text-xs"
                />
              </label>

              <div className="sm:col-span-2 rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-2 bg-slate-50 dark:bg-slate-800/40">
                <div className="font-semibold flex items-center gap-1.5">
                  <FileCheck className="w-4 h-4 text-teal-700 dark:text-teal-300" />
                  Optional Verification Document (Private — deleted after admin review)
                </div>
                <div className="flex flex-wrap gap-2 items-center">
                  <select
                    value={verDocType}
                    onChange={(e) => setVerDocType(e.target.value as 'id_proof' | 'qualification')}
                    className="min-h-[36px] px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
                  >
                    <option value="id_proof">ID Proof</option>
                    <option value="qualification">Qualification Certificate</option>
                  </select>
                  <input
                    type="file"
                    accept="application/pdf,image/png,image/jpeg,image/webp"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      if (!f) return;
                      if (f.size > 500000) {
                        setBanner({ type: 'err', text: 'Verification file must be under 500 KB.' });
                        return;
                      }
                      const mime = f.type as TeacherVerificationDoc['mimeType'];
                      if (!['application/pdf', 'image/png', 'image/jpeg', 'image/webp'].includes(mime)) {
                        setBanner({ type: 'err', text: 'Allowed types: PDF, PNG, JPG, WEBP.' });
                        return;
                      }
                      try {
                        const dataUrl = await readFileAsDataUrl(f);
                        setVerDocFile({ fileName: f.name, mimeType: mime, dataUrl });
                      } catch {
                        setBanner({ type: 'err', text: 'Could not read verification file.' });
                      }
                    }}
                    className="text-xs"
                  />
                </div>
                {verDocFile && (
                  <div className="text-[11px] text-teal-700 dark:text-teal-300">
                    Attached: {verDocFile.fileName}
                  </div>
                )}
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowProfileModal(false)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                {t.settings.cancel}
              </button>
              <button
                type="submit"
                disabled={savingProfile}
                className="min-h-[40px] px-5 rounded-xl bg-blue-900 text-white text-xs font-semibold cursor-pointer"
              >
                {savingProfile ? 'Saving...' : 'Submit for Approval'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Send Class Request Modal */}
      {requestTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSendClassRequest}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">
                Request Class with {requestTarget.fullName}
              </h3>
              <button type="button" onClick={() => setRequestTarget(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <label className="font-semibold block">Who is this class for?</label>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setReqMode('adult_self')}
                  className={`min-h-[38px] px-3 rounded-xl border font-semibold cursor-pointer ${
                    reqMode === 'adult_self' ? 'bg-blue-900 text-white border-blue-900' : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  Myself (18+ Adult)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setReqMode('child_via_parent');
                    setReqLearnerName('');
                  }}
                  className={`min-h-[38px] px-3 rounded-xl border font-semibold cursor-pointer ${
                    reqMode === 'child_via_parent' ? 'bg-blue-900 text-white border-blue-900' : 'border-slate-300 dark:border-slate-700'
                  }`}
                >
                  My Child (Parent)
                </button>
              </div>
              {reqMode === 'child_via_parent' && (
                <p className="text-[11px] text-blue-800 dark:text-teal-300">
                  Parent/guardian manages all requests, chat, and classes. Direct teacher-child chat is prohibited.
                </p>
              )}
            </div>

            {reqMode === 'child_via_parent' && (
              <label className="block space-y-1 text-xs">
                <span className="font-semibold">Child&apos;s First Name *</span>
                <input
                  required
                  value={reqLearnerName}
                  onChange={(e) => setReqLearnerName(e.target.value)}
                  className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
                />
              </label>
            )}

            <label className="block space-y-1 text-xs">
              <span className="font-semibold">Subject *</span>
              <input
                required
                value={reqSubject}
                onChange={(e) => setReqSubject(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-semibold">Preferred Day & Time *</span>
              <input
                required
                value={reqPrefTime}
                onChange={(e) => setReqPrefTime(e.target.value)}
                className="w-full min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </label>

            <label className="block space-y-1 text-xs">
              <span className="font-semibold">Short Message *</span>
              <textarea
                required
                rows={3}
                value={reqMessage}
                onChange={(e) => setReqMessage(e.target.value)}
                placeholder="Share learning goals (do not include OTP, bank, or advance payment info)."
                className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800"
              />
            </label>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRequestTarget(null)}
                className="min-h-[40px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                {t.settings.cancel}
              </button>
              <button
                type="submit"
                disabled={sendingRequest}
                className="min-h-[40px] px-5 rounded-xl bg-orange-600 text-white text-xs font-semibold cursor-pointer"
              >
                {sendingRequest ? 'Sending...' : 'Send Request'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reviews Modal */}
      {reviewsTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">
                Reviews for {reviewsTarget.fullName}
              </h3>
              <button type="button" onClick={() => setReviewsTarget(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-[11px] text-slate-500">{t.teachers.attendedOnlyReviewHint}</p>
            {loadingReviews ? (
              <Loader2 className="w-5 h-5 animate-spin mx-auto" />
            ) : teacherReviews.length === 0 ? (
              <p className="text-xs text-slate-500 py-4 text-center">No attended reviews yet.</p>
            ) : (
              <div className="space-y-3">
                {teacherReviews.map((rev) => (
                  <div
                    key={rev.reviewId}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold">{rev.reviewerName}</span>
                      <span className="text-amber-600 font-bold tabular-nums">★ {rev.rating}/5</span>
                    </div>
                    <p className="text-slate-600 dark:text-slate-300">{rev.comment}</p>
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setReviewsTarget(null);
                          setReportTarget({
                            type: 'teacher_review',
                            id: rev.reviewId,
                            label: `Review by ${rev.reviewerName}`,
                          });
                        }}
                        className="text-[11px] text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        Report review
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Safety Report Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitReport}
            className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-base">Report: {reportTarget.label}</h3>
              <button type="button" onClick={() => setReportTarget(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <textarea
              required
              minLength={4}
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Explain the safety concern..."
              className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="min-h-[38px] px-4 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
              >
                {t.settings.cancel}
              </button>
              <button
                type="submit"
                className="min-h-[38px] px-4 rounded-xl bg-red-600 text-white text-xs font-semibold cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
