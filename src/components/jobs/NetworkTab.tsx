import React, { useEffect, useState } from 'react';
import {
  Ban,
  Bell,
  Check,
  Flag,
  Heart,
  ImagePlus,
  Loader2,
  MessageCircle,
  Send,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { useAuth } from '../../context/AuthContext';
import { db } from '../../firebase';
import { api } from '../../services/api';
import {
  ChatMessageDoc,
  ConnectionDoc,
  NetworkPostDoc,
  NotificationDoc,
  PostCommentDoc,
  PublicProfileDoc,
} from '../../types/hub';

async function compressPostImage(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const maxDim = 720;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject(new Error('Canvas error'));
      ctx.drawImage(img, 0, 0, w, h);
      resolve(canvas.toDataURL('image/jpeg', 0.72));
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Image load failed'));
    };
    img.src = url;
  });
}

export const NetworkTab: React.FC = () => {
  const { user, account, getIdToken } = useAuth();
  const [subMode, setSubMode] = useState<'feed' | 'people' | 'chat' | 'notifications'>('feed');

  const [profiles, setProfiles] = useState<PublicProfileDoc[]>([]);
  const [connections, setConnections] = useState<ConnectionDoc[]>([]);
  const [followingUids, setFollowingUids] = useState<Set<string>>(new Set());
  const [blockedUids, setBlockedUids] = useState<Set<string>>(new Set());
  const [posts, setPosts] = useState<NetworkPostDoc[]>([]);
  const [likedPostIds, setLikedPostIds] = useState<Set<string>>(new Set());
  const [commentsByPost, setCommentsByPost] = useState<Record<string, PostCommentDoc[]>>({});
  const [commentInputs, setCommentInputs] = useState<Record<string, string>>({});
  const [notifications, setNotifications] = useState<NotificationDoc[]>([]);

  const [postText, setPostText] = useState('');
  const [postImg, setPostImg] = useState<string>('');
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Chat state
  const [activeConn, setActiveConn] = useState<ConnectionDoc | null>(null);
  const [chatMessages, setChatMessages] = useState<ChatMessageDoc[]>([]);
  const [chatInput, setChatInput] = useState('');

  const loadNetwork = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const [profSnap, connASnap, connBSnap, folSnap, blkSnap, postSnap, notifSnap] =
        await Promise.all([
          getDocs(query(collection(db, 'profiles'), limit(40))),
          getDocs(query(collection(db, 'connections'), where('userA', '==', user.uid))),
          getDocs(query(collection(db, 'connections'), where('userB', '==', user.uid))),
          getDocs(query(collection(db, 'follows'), where('followerUid', '==', user.uid))),
          getDocs(query(collection(db, 'userBlocks'), where('blockerUid', '==', user.uid))),
          getDocs(query(collection(db, 'posts'), orderBy('createdAt', 'desc'), limit(25))),
          getDocs(query(collection(db, 'notifications'), where('recipientUid', '==', user.uid))),
        ]);

      setProfiles(profSnap.docs.map((d) => d.data() as PublicProfileDoc));
      const allConnsMap = new Map<string, ConnectionDoc>();
      [...connASnap.docs, ...connBSnap.docs].forEach((d) => {
        const c = d.data() as ConnectionDoc;
        allConnsMap.set(c.connId, c);
      });
      setConnections(Array.from(allConnsMap.values()));
      setFollowingUids(new Set(folSnap.docs.map((d) => (d.data() as { targetUid: string }).targetUid)));
      setBlockedUids(new Set(blkSnap.docs.map((d) => (d.data() as { blockedUid: string }).blockedUid)));
      const loadedPosts = postSnap.docs.map((d) => d.data() as NetworkPostDoc);
      setPosts(loadedPosts);

      // Check which posts current user liked
      const likedSet = new Set<string>();
      await Promise.all(
        loadedPosts.map(async (p) => {
          const lSnap = await getDoc(doc(db, 'posts', p.postId, 'likes', user.uid));
          if (lSnap.exists()) likedSet.add(p.postId);
        })
      );
      setLikedPostIds(likedSet);

      const notifs = notifSnap.docs
        .map((d) => d.data() as NotificationDoc)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
      setNotifications(notifs);
    } catch (err) {
      console.warn('Network load warning:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadNetwork();
  }, [user?.uid]);

  // Real-time 1-on-1 chat messages listener (split queries matching firestore.rules list rule)
  useEffect(() => {
    if (!user || !activeConn || activeConn.status !== 'accepted') {
      setChatMessages([]);
      return;
    }
    let sentList: ChatMessageDoc[] = [];
    let recvList: ChatMessageDoc[] = [];
    const merge = () => {
      const map = new Map<string, ChatMessageDoc>();
      [...sentList, ...recvList].forEach((m) => map.set(m.msgId, m));
      setChatMessages(
        Array.from(map.values()).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      );
    };
    const msgRef = collection(db, 'chats', activeConn.connId, 'messages');
    const unsubA = onSnapshot(query(msgRef, where('senderUid', '==', user.uid)), (snap) => {
      sentList = snap.docs.map((d) => d.data() as ChatMessageDoc);
      merge();
    });
    const unsubB = onSnapshot(query(msgRef, where('recipientUid', '==', user.uid)), (snap) => {
      recvList = snap.docs.map((d) => d.data() as ChatMessageDoc);
      merge();
    });
    return () => {
      unsubA();
      unsubB();
    };
  }, [user?.uid, activeConn?.connId]);

  if (!user || !account) return null;

  if (!account.is18Plus) {
    return (
      <div className="rounded-2xl border border-amber-200 dark:border-amber-900 bg-amber-50 dark:bg-amber-950/30 p-6 text-sm text-amber-900 dark:text-amber-200">
        Community Network and messaging are restricted to users aged 18+.
      </div>
    );
  }

  const visibleProfiles = profiles.filter(
    (p) => p.uid !== user.uid && !blockedUids.has(p.uid)
  );
  const visiblePosts = posts.filter((p) => !blockedUids.has(p.authorUid));
  const acceptedConns = connections.filter((c) => c.status === 'accepted');
  const pendingIncoming = connections.filter(
    (c) => c.status === 'pending' && c.requesterUid !== user.uid
  );

  const getConnWith = (otherUid: string) => {
    const connId = [user.uid, otherUid].sort().join('_');
    return connections.find((c) => c.connId === connId);
  };

  const getPeerName = (otherUid: string) =>
    profiles.find((p) => p.uid === otherUid)?.fullName || 'Learner';

  const handleCreatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (postText.trim().length < 2) return;
    setBusy(true);
    setStatusMsg(null);
    try {
      const token = await getIdToken();
      if (token) {
        const safety = await api.screenSafety(token, { contentType: 'post', text: postText });
        if (!safety.safe || safety.asksForMoney) {
          setStatusMsg(safety.reason || 'Post blocked by safety check.');
          setBusy(false);
          return;
        }
      }
      const postId = `post_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const now = new Date().toISOString();
      const myProf = profiles.find((p) => p.uid === user.uid);
      const docData: NetworkPostDoc = {
        postId,
        authorUid: user.uid,
        authorName: myProf?.fullName || account.fullName,
        authorHeadline: myProf?.headline || '',
        text: postText.trim().slice(0, 1500),
        ...(postImg ? { imageDataUrl: postImg } : {}),
        likeCount: 0,
        commentCount: 0,
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'posts', postId), docData);
      setPosts((prev) => [docData, ...prev]);
      setPostText('');
      setPostImg('');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not publish post.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleLike = async (post: NetworkPostDoc) => {
    try {
      const isLiked = likedPostIds.has(post.postId);
      const now = new Date().toISOString();
      const batch = writeBatch(db);
      const likeRef = doc(db, 'posts', post.postId, 'likes', user.uid);
      const postRef = doc(db, 'posts', post.postId);

      if (isLiked) {
        batch.delete(likeRef);
        batch.update(postRef, {
          likeCount: Math.max(0, post.likeCount - 1),
          updatedAt: now,
        });
      } else {
        batch.set(likeRef, { uid: user.uid, createdAt: now });
        batch.update(postRef, {
          likeCount: post.likeCount + 1,
          updatedAt: now,
        });
      }

      await batch.commit();
      setLikedPostIds((prev) => {
        const next = new Set(prev);
        if (isLiked) next.delete(post.postId);
        else next.add(post.postId);
        return next;
      });
      setPosts((prev) =>
        prev.map((p) =>
          p.postId === post.postId
            ? { ...p, likeCount: isLiked ? Math.max(0, p.likeCount - 1) : p.likeCount + 1 }
            : p
        )
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not update reaction.');
    }
  };

  const loadComments = async (postId: string) => {
    try {
      const snap = await getDocs(
        query(collection(db, 'posts', postId, 'comments'), orderBy('createdAt', 'asc'))
      );
      setCommentsByPost((prev) => ({
        ...prev,
        [postId]: snap.docs.map((d) => d.data() as PostCommentDoc),
      }));
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not load comments.');
    }
  };

  const handleAddComment = async (post: NetworkPostDoc) => {
    const text = (commentInputs[post.postId] || '').trim();
    if (!text) return;
    try {
      const now = new Date().toISOString();
      const commentId = `c_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const commentDoc: PostCommentDoc = {
        commentId,
        authorUid: user.uid,
        authorName: account.fullName,
        text: text.slice(0, 500),
        createdAt: now,
      };
      const batch = writeBatch(db);
      batch.set(doc(db, 'posts', post.postId, 'comments', commentId), commentDoc);
      batch.update(doc(db, 'posts', post.postId), {
        commentCount: post.commentCount + 1,
        updatedAt: now,
      });
      await batch.commit();

      setCommentInputs((prev) => ({ ...prev, [post.postId]: '' }));
      setCommentsByPost((prev) => ({
        ...prev,
        [post.postId]: [...(prev[post.postId] || []), commentDoc],
      }));
      setPosts((prev) =>
        prev.map((p) => (p.postId === post.postId ? { ...p, commentCount: p.commentCount + 1 } : p))
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not post comment.');
    }
  };

  const handleConnect = async (targetUid: string) => {
    try {
      const sorted = [user.uid, targetUid].sort();
      const connId = `${sorted[0]}_${sorted[1]}`;
      const now = new Date().toISOString();
      const connDoc: ConnectionDoc = {
        connId,
        userA: sorted[0],
        userB: sorted[1],
        requesterUid: user.uid,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      };
      await setDoc(doc(db, 'connections', connId), connDoc);
      const notifId = `n_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'notifications', notifId), {
        notifId,
        recipientUid: targetUid,
        actorUid: user.uid,
        type: 'connection_request',
        title: 'New Connection Request',
        body: `${account.fullName} wants to connect with you.`,
        read: false,
        createdAt: now,
      }).catch(() => {});
      setConnections((prev) => [...prev.filter((c) => c.connId !== connId), connDoc]);
      setStatusMsg('Connection request sent!');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not send connection request.');
    }
  };

  const handleRespondConn = async (conn: ConnectionDoc, status: 'accepted' | 'rejected') => {
    try {
      const now = new Date().toISOString();
      await updateDoc(doc(db, 'connections', conn.connId), { status, updatedAt: now });
      setConnections((prev) =>
        prev.map((c) => (c.connId === conn.connId ? { ...c, status } : c))
      );
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not respond to connection request.');
    }
  };

  const handleDisconnectConn = async (conn: ConnectionDoc) => {
    try {
      await deleteDoc(doc(db, 'connections', conn.connId));
      setConnections((prev) => prev.filter((c) => c.connId !== conn.connId));
      if (activeConn?.connId === conn.connId) setActiveConn(null);
      setStatusMsg('Disconnected.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not disconnect.');
    }
  };

  const handleBlockUser = async (targetUid: string) => {
    try {
      const blockId = `${user.uid}_${targetUid}`;
      await setDoc(doc(db, 'userBlocks', blockId), {
        blockerUid: user.uid,
        blockedUid: targetUid,
        createdAt: new Date().toISOString(),
      });
      setBlockedUids((prev) => new Set(prev).add(targetUid));
      setStatusMsg('User blocked.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not block user.');
    }
  };

  const handleReportTarget = async (targetType: 'post' | 'profile', targetId: string) => {
    try {
      const reportId = `rep_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      await setDoc(doc(db, 'safetyReports', reportId), {
        reportId,
        reporterUid: user.uid,
        targetType,
        targetId,
        reason: 'Reported by community member for safety review',
        status: 'pending',
        createdAt: new Date().toISOString(),
      });
      setStatusMsg('Reported for Admin review.');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not send report.');
    }
  };

  const handleSendChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeConn || !chatInput.trim()) return;
    try {
      const recipientUid = activeConn.userA === user.uid ? activeConn.userB : activeConn.userA;
      const msgId = `m_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      const msgDoc: ChatMessageDoc = {
        msgId,
        senderUid: user.uid,
        senderName: account.fullName,
        recipientUid,
        text: chatInput.trim().slice(0, 1000),
        createdAt: new Date().toISOString(),
      };
      await setDoc(doc(db, 'chats', activeConn.connId, 'messages', msgId), msgDoc);
      setChatInput('');
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Could not send message.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setSubMode('feed')}
          className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold cursor-pointer ${
            subMode === 'feed'
              ? 'bg-blue-900 text-white'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
          }`}
        >
          Community Feed
        </button>
        <button
          type="button"
          onClick={() => setSubMode('people')}
          className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold cursor-pointer ${
            subMode === 'people'
              ? 'bg-blue-900 text-white'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <Users className="w-3.5 h-3.5 inline mr-1" />
          People ({visibleProfiles.length})
        </button>
        <button
          type="button"
          onClick={() => setSubMode('chat')}
          className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold cursor-pointer ${
            subMode === 'chat'
              ? 'bg-blue-900 text-white'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <MessageCircle className="w-3.5 h-3.5 inline mr-1" />
          My Connections ({acceptedConns.length})
        </button>
        <button
          type="button"
          onClick={() => setSubMode('notifications')}
          className={`min-h-[40px] px-4 rounded-xl text-xs font-semibold cursor-pointer ${
            subMode === 'notifications'
              ? 'bg-blue-900 text-white'
              : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800'
          }`}
        >
          <Bell className="w-3.5 h-3.5 inline mr-1" />
          Alerts ({notifications.filter((n) => !n.read).length + pendingIncoming.length})
        </button>
      </div>

      {statusMsg && (
        <div className="rounded-xl border border-teal-200 dark:border-teal-800 bg-teal-50/70 dark:bg-teal-950/30 p-3 text-xs font-semibold text-teal-800 dark:text-teal-200">
          {statusMsg}
        </div>
      )}

      {loading ? (
        <div className="py-10 text-center">
          <Loader2 className="w-7 h-7 animate-spin mx-auto text-blue-900 dark:text-teal-300" />
        </div>
      ) : (
        <>
          {/* 1. Community Feed */}
          {subMode === 'feed' && (
            <div className="space-y-5 max-w-2xl">
              <form
                onSubmit={handleCreatePost}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3"
              >
                <textarea
                  rows={2}
                  maxLength={1500}
                  value={postText}
                  onChange={(e) => setPostText(e.target.value)}
                  placeholder="Share a skill update, project milestone, or helpful learning tip..."
                  className="w-full p-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-sm"
                />
                {postImg && (
                  <div className="relative inline-block">
                    <img src={postImg} alt="Upload preview" className="max-h-40 rounded-xl" />
                    <button
                      type="button"
                      onClick={() => setPostImg('')}
                      className="absolute top-1 right-1 p-1 rounded-full bg-black/70 text-white cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
                <div className="flex items-center justify-between">
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600 dark:text-slate-300 cursor-pointer">
                    <ImagePlus className="w-4 h-4" />
                    Add Image
                    <input
                      type="file"
                      accept="image/*"
                      onChange={async (e) => {
                        const f = e.target.files?.[0];
                        if (!f) return;
                        const dataUrl = await compressPostImage(f).catch(() => '');
                        if (dataUrl && dataUrl.length < 270000) setPostImg(dataUrl);
                      }}
                      className="hidden"
                    />
                  </label>
                  <button
                    type="submit"
                    disabled={busy || postText.trim().length < 2}
                    className="min-h-[40px] px-5 rounded-xl bg-orange-600 hover:bg-orange-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                  >
                    Post
                  </button>
                </div>
              </form>

              {visiblePosts.length === 0 ? (
                <p className="text-sm text-slate-500">No community posts yet. Be the first to share!</p>
              ) : (
                visiblePosts.map((post) => {
                  const liked = likedPostIds.has(post.postId);
                  const postComments = commentsByPost[post.postId];
                  return (
                    <div
                      key={post.postId}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-3"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-bold text-sm text-slate-900 dark:text-white">
                            {post.authorName}
                          </div>
                          {post.authorHeadline && (
                            <div className="text-xs text-slate-500">{post.authorHeadline}</div>
                          )}
                        </div>
                        {post.authorUid !== user.uid && (
                          <div className="flex gap-1">
                            <button
                              type="button"
                              onClick={() => void handleReportTarget('post', post.postId)}
                              title="Report post"
                              className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Flag className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleBlockUser(post.authorUid)}
                              title="Block user"
                              className="p-1.5 text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <Ban className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>

                      <p className="text-sm text-slate-800 dark:text-slate-200 whitespace-pre-line">
                        {post.text}
                      </p>

                      {post.imageDataUrl && (
                        <img
                          src={post.imageDataUrl}
                          alt="Post attachment"
                          className="rounded-xl max-h-72 object-cover"
                        />
                      )}

                      <div className="flex items-center gap-4 pt-2 border-t border-slate-100 dark:border-slate-800 text-xs font-semibold">
                        <button
                          type="button"
                          onClick={() => void handleToggleLike(post)}
                          className={`inline-flex items-center gap-1.5 cursor-pointer ${
                            liked ? 'text-red-600' : 'text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          <Heart className={`w-4 h-4 ${liked ? 'fill-red-600' : ''}`} />
                          {post.likeCount}
                        </button>
                        <button
                          type="button"
                          onClick={() => void loadComments(post.postId)}
                          className="inline-flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer"
                        >
                          <MessageCircle className="w-4 h-4" />
                          Comments ({post.commentCount})
                        </button>
                      </div>

                      {postComments !== undefined && (
                        <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                          {postComments.map((c) => (
                            <div key={c.commentId} className="text-xs bg-slate-50 dark:bg-slate-800/40 p-2.5 rounded-xl">
                              <span className="font-bold">{c.authorName}: </span>
                              <span>{c.text}</span>
                            </div>
                          ))}
                          <div className="flex gap-2">
                            <input
                              type="text"
                              value={commentInputs[post.postId] || ''}
                              onChange={(e) =>
                                setCommentInputs((prev) => ({
                                  ...prev,
                                  [post.postId]: e.target.value,
                                }))
                              }
                              placeholder="Write a comment..."
                              className="flex-1 min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => void handleAddComment(post)}
                              className="min-h-[36px] px-3 rounded-xl bg-blue-900 text-white text-xs font-semibold cursor-pointer"
                            >
                              Send
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* 2. Discover People */}
          {subMode === 'people' && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {visibleProfiles.length === 0 ? (
                <p className="text-sm text-slate-500">
                  No other public profiles yet. Create yours in the My Profile tab!
                </p>
              ) : (
                visibleProfiles.map((prof) => {
                  const conn = getConnWith(prof.uid);
                  const following = followingUids.has(prof.uid);
                  return (
                    <div
                      key={prof.uid}
                      className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex flex-col justify-between gap-4"
                    >
                      <div className="space-y-1.5">
                        <div className="font-display font-bold text-base text-slate-900 dark:text-white">
                          {prof.fullName}
                        </div>
                        <div className="text-xs text-slate-600 dark:text-slate-300">
                          {prof.headline || 'Digital Learning Hub Member'}
                        </div>
                        {prof.location && <div className="text-xs text-slate-400">{prof.location}</div>}
                        {prof.skills && prof.skills.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {prof.skills.slice(0, 4).map((s) => (
                              <span
                                key={s}
                                className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-[11px]"
                              >
                                {s}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      <div className="flex flex-wrap gap-2">
                        {!conn ? (
                          <button
                            type="button"
                            onClick={() => void handleConnect(prof.uid)}
                            className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-xl bg-blue-900 text-white text-xs font-semibold cursor-pointer"
                          >
                            <UserPlus className="w-3.5 h-3.5" />
                            Connect
                          </button>
                        ) : (
                          <span className="min-h-[36px] px-3 inline-flex items-center rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-semibold capitalize">
                            {conn.status}
                          </span>
                        )}

                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const fId = `${user.uid}_${prof.uid}`;
                              if (following) {
                                await deleteDoc(doc(db, 'follows', fId));
                                setFollowingUids((p) => {
                                  const n = new Set(p);
                                  n.delete(prof.uid);
                                  return n;
                                });
                              } else {
                                await setDoc(doc(db, 'follows', fId), {
                                  followerUid: user.uid,
                                  targetUid: prof.uid,
                                  createdAt: new Date().toISOString(),
                                });
                                setFollowingUids((p) => new Set(p).add(prof.uid));
                              }
                            } catch (err) {
                              setStatusMsg(err instanceof Error ? err.message : 'Could not update follow state.');
                            }
                          }}
                          className="min-h-[36px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold cursor-pointer"
                        >
                          {following ? 'Following' : 'Follow'}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* 3. Private 1-on-1 Messages */}
          {subMode === 'chat' && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-2">
                <h3 className="font-display font-bold text-sm">My Connections</h3>
                {acceptedConns.length === 0 ? (
                  <p className="text-xs text-slate-500">
                    Messaging opens once a connection request is accepted.
                  </p>
                ) : (
                  acceptedConns.map((c) => {
                    const peerUid = c.userA === user.uid ? c.userB : c.userA;
                    return (
                      <div key={c.connId} className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => setActiveConn(c)}
                          className={`flex-1 text-left px-3 py-2.5 rounded-xl text-xs font-semibold cursor-pointer ${
                            activeConn?.connId === c.connId
                              ? 'bg-blue-900 text-white'
                              : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {getPeerName(peerUid)}
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDisconnectConn(c)}
                          title="Disconnect"
                          className="px-2 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-[11px] font-semibold text-slate-500 hover:text-red-600 cursor-pointer"
                        >
                          Disconnect
                        </button>
                      </div>
                    );
                  })
                )}
              </div>

              <div className="md:col-span-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col h-96">
                {!activeConn ? (
                  <div className="flex-1 flex items-center justify-center text-xs text-slate-500">
                    Select a connection to chat.
                  </div>
                ) : (
                  <>
                    <div className="flex-1 overflow-y-auto space-y-2 pr-1">
                      {chatMessages.map((m) => (
                        <div
                          key={m.msgId}
                          className={`flex ${m.senderUid === user.uid ? 'justify-end' : 'justify-start'}`}
                        >
                          <div
                            className={`max-w-[75%] px-3 py-2 rounded-xl text-xs ${
                              m.senderUid === user.uid
                                ? 'bg-blue-900 text-white'
                                : 'bg-slate-100 dark:bg-slate-800'
                            }`}
                          >
                            {m.text}
                          </div>
                        </div>
                      ))}
                    </div>
                    <form onSubmit={handleSendChat} className="pt-3 border-t border-slate-100 dark:border-slate-800 flex gap-2">
                      <input
                        type="text"
                        value={chatInput}
                        onChange={(e) => setChatInput(e.target.value)}
                        placeholder="Write a message..."
                        className="flex-1 min-h-[40px] px-3 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-xs"
                      />
                      <button
                        type="submit"
                        disabled={!chatInput.trim()}
                        className="min-h-[40px] px-4 rounded-xl bg-orange-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-40"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  </>
                )}
              </div>
            </div>
          )}

          {/* 4. Notifications & Connection Requests */}
          {subMode === 'notifications' && (
            <div className="space-y-4 max-w-2xl">
              {pendingIncoming.map((conn) => (
                <div
                  key={conn.connId}
                  className="rounded-2xl border border-blue-200 dark:border-teal-800 bg-blue-50/50 dark:bg-teal-950/20 p-4 flex items-center justify-between gap-3"
                >
                  <div className="text-xs font-semibold">
                    Connection request from {getPeerName(conn.requesterUid)}
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleRespondConn(conn, 'accepted')}
                      className="inline-flex items-center gap-1 min-h-[34px] px-3 rounded-lg bg-teal-600 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      Accept
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleRespondConn(conn, 'rejected')}
                      className="min-h-[34px] px-3 rounded-lg border border-slate-300 text-xs font-semibold cursor-pointer"
                    >
                      Decline
                    </button>
                  </div>
                </div>
              ))}

              {notifications.length === 0 && pendingIncoming.length === 0 ? (
                <p className="text-sm text-slate-500">No alerts right now.</p>
              ) : (
                notifications.map((n) => (
                  <div
                    key={n.notifId}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex items-center justify-between gap-3"
                  >
                    <div>
                      <div className="font-bold text-xs">{n.title}</div>
                      <div className="text-xs text-slate-600 dark:text-slate-300">{n.body}</div>
                    </div>
                    {!n.read && (
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await updateDoc(doc(db, 'notifications', n.notifId), { read: true });
                            setNotifications((prev) =>
                              prev.map((x) => (x.notifId === n.notifId ? { ...x, read: true } : x))
                            );
                          } catch (err) {
                            setStatusMsg(err instanceof Error ? err.message : 'Could not mark alert as read.');
                          }
                        }}
                        className="text-xs font-semibold text-blue-900 dark:text-teal-300 cursor-pointer"
                      >
                        Mark Read
                      </button>
                    )}
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
