import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { getMessageAttachment, getMessages, getMessageThread, sendMessage } from "../services/api";

const MAX_ATTACHMENT_BYTES = 3 * 1024 * 1024;
const allowedAttachmentTypes = new Set([
  "image/jpeg", "image/png", "image/gif", "image/webp",
  "video/mp4", "video/webm", "video/quicktime",
  "audio/webm", "audio/mp4", "audio/ogg", "audio/mpeg", "audio/wav",
]);

function messagePreview(message) {
  if (message?.body) return message.body;
  if (message?.attachment?.mimeType.startsWith("image/")) return "Image";
  if (message?.attachment?.mimeType.startsWith("video/")) return "Video";
  if (message?.attachment?.mimeType.startsWith("audio/")) return "Voice message";
  return "Start a conversation about this item";
}

function MessageAttachment({ message }) {
  const containerRef = useRef(null);
  const [visible, setVisible] = useState(false);
  const [source, setSource] = useState("");
  const [loadError, setLoadError] = useState("");
  const { attachment } = message;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return undefined;
    if (!("IntersectionObserver" in window)) {
      setVisible(true);
      return undefined;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { rootMargin: "160px" });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!visible) return undefined;
    let active = true;
    let objectUrl = "";
    getMessageAttachment(message.messageId)
      .then((blob) => {
        objectUrl = URL.createObjectURL(blob);
        if (active) setSource(objectUrl);
        else URL.revokeObjectURL(objectUrl);
      })
      .catch((error) => { if (active) setLoadError(error.message); });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [message.messageId, visible]);

  return <div className="message-attachment" ref={containerRef}>
    {loadError ? <small role="alert">{loadError}</small> : !source ? <small>{visible ? "Loading attachment…" : attachment.name}</small> : attachment.mimeType.startsWith("image/")
      ? <img src={source} alt={attachment.name} loading="lazy" />
      : attachment.mimeType.startsWith("video/")
        ? <video src={source} controls preload="metadata" />
        : <audio src={source} controls preload="metadata" />}
  </div>;
}

function conversationKey(message, userId) {
  const otherUserId = String(message.senderId) === String(userId) ? String(message.recipientId) : String(message.senderId);
  return { key: `${message.productId}:${[String(userId), otherUserId].sort().join(":")}`, otherUserId };
}

export default function MessagePanel({ profile }) {
  const [searchParams, setSearchParams] = useSearchParams();
  const [messages, setMessages] = useState([]);
  const [thread, setThread] = useState([]);
  const [threadInfo, setThreadInfo] = useState(null);
  const [draft, setDraft] = useState("");
  const [selected, setSelected] = useState(() => ({
    otherUserId: searchParams.get("with") || "",
    productId: searchParams.get("product") || "",
  }));
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [pendingAttachment, setPendingAttachment] = useState(null);
  const [recording, setRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const imageInputRef = useRef(null);
  const videoInputRef = useRef(null);
  const recorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const recordingChunksRef = useRef([]);
  const recordingTimerRef = useRef(null);
  const recordingIntervalRef = useRef(null);
  const mountedRef = useRef(false);

  useEffect(() => {
    const otherUserId = searchParams.get("with") || "";
    const productId = searchParams.get("product") || "";
    if (otherUserId && productId) setSelected({ otherUserId, productId });
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    const refresh = () => getMessages()
      .then((items) => { if (active) setMessages(items); })
      .catch((requestError) => { if (active) setError(requestError.message); })
      .finally(() => { if (active) setLoading(false); });
    refresh();
    const timer = window.setInterval(refresh, 12000);
    return () => { active = false; window.clearInterval(timer); };
  }, [profile.id]);

  useEffect(() => {
    if (!selected.otherUserId || !selected.productId) {
      setThread([]);
      setThreadInfo(null);
      return undefined;
    }

    let active = true;
    let readRefreshSent = false;
    const refresh = () => getMessageThread(selected.otherUserId, selected.productId)
      .then((result) => {
        if (!active) return;
        setThreadInfo(result);
        setThread(result.messages);
        if (!readRefreshSent) {
          readRefreshSent = true;
          window.dispatchEvent(new Event("kabsuhayan:messages"));
          window.dispatchEvent(new Event("kabsuhayan:notifications"));
        }
        const readAt = new Date().toISOString();
        setMessages((current) => current.map((message) =>
          String(message.productId) === String(selected.productId)
            && String(message.senderId) === String(selected.otherUserId)
            && String(message.recipientId) === String(profile.id)
            ? { ...message, readAt: message.readAt || readAt }
            : message
        ));
        setError("");
      })
      .catch((requestError) => { if (active) setError(requestError.message); });
    refresh();
    const timer = window.setInterval(refresh, 8000);
    return () => { active = false; window.clearInterval(timer); };
  }, [profile.id, selected.otherUserId, selected.productId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      window.clearTimeout(recordingTimerRef.current);
      window.clearInterval(recordingIntervalRef.current);
      if (recorderRef.current?.state === "recording") recorderRef.current.stop();
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
    };
  }, []);

  const conversations = useMemo(() => {
    const grouped = new Map();
    for (const message of messages) {
      const { key, otherUserId } = conversationKey(message, profile.id);
      const current = grouped.get(key);
      const otherName = String(message.senderId) === String(profile.id) ? message.recipientName : message.senderName;
      if (!current) {
        grouped.set(key, {
          key,
          otherUserId,
          otherName,
          productId: String(message.productId),
          productTitle: message.productTitle,
          lastMessage: message,
          unread: String(message.recipientId) === String(profile.id) && !message.readAt ? 1 : 0,
        });
      } else if (String(message.recipientId) === String(profile.id) && !message.readAt) {
        current.unread += 1;
      }
    }
    return [...grouped.values()].sort((a, b) => new Date(b.lastMessage.createdAt) - new Date(a.lastMessage.createdAt));
  }, [messages, profile.id]);

  const hasSelection = Boolean(selected.otherUserId && selected.productId);
  const visibleConversations = useMemo(() => {
    const selectedExists = conversations.some((item) =>
      item.otherUserId === selected.otherUserId && item.productId === selected.productId
    );
    const items = conversations.map((item) =>
      item.otherUserId === selected.otherUserId && item.productId === selected.productId && threadInfo?.product?.title
        ? { ...item, productTitle: threadInfo.product.title }
        : item
    );
    if (!hasSelection || selectedExists || !threadInfo?.product) return items;

    return [{
      key: `${selected.productId}:${[String(profile.id), selected.otherUserId].sort().join(":")}`,
      otherUserId: selected.otherUserId,
      otherName: threadInfo.otherUser?.name || "Student",
      productId: selected.productId,
      productTitle: threadInfo.product.title,
      lastMessage: thread[thread.length - 1] || null,
      unread: 0,
    }, ...items];
  }, [conversations, hasSelection, profile.id, selected.otherUserId, selected.productId, thread, threadInfo]);
  const selectedConversation = visibleConversations.find((item) =>
    item.otherUserId === selected.otherUserId && item.productId === selected.productId
  );
  const otherName = threadInfo?.otherUser?.name || selectedConversation?.otherName || "Conversation";
  const productTitle = threadInfo?.product?.title || selectedConversation?.productTitle || "listing";

  const openConversation = (conversation) => {
    setSelected({ otherUserId: conversation.otherUserId, productId: conversation.productId });
    setSearchParams({ with: conversation.otherUserId, product: conversation.productId });
  };

  const closeConversation = () => {
    setSelected({ otherUserId: "", productId: "" });
    setSearchParams({});
  };

  const submit = async (event) => {
    event.preventDefault();
    const body = draft.trim();
    if ((!body && !pendingAttachment) || !selected.otherUserId || !selected.productId) return;
    setSending(true);
    setError("");
    try {
      await sendMessage({ recipientId: selected.otherUserId, productId: selected.productId, body, attachment: pendingAttachment });
      setDraft("");
      setPendingAttachment(null);
      const result = await getMessageThread(selected.otherUserId, selected.productId);
      setThreadInfo(result);
      setThread(result.messages);
      const inbox = await getMessages();
      setMessages(inbox);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSending(false);
    }
  };

  const prepareAttachment = async (file) => {
    if (!file) return;
    if (!allowedAttachmentTypes.has(file.type)) {
      setError("Choose a supported image, video, or voice recording.");
      return;
    }
    if (file.size > MAX_ATTACHMENT_BYTES) {
      setError("Attachments must be 3 MB or smaller.");
      return;
    }
    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(new Error("Could not read this attachment."));
        reader.readAsDataURL(file);
      });
      setPendingAttachment({ name: file.name, mimeType: file.type, dataUrl });
      setError("");
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const toggleVoiceRecording = async () => {
    if (recorderRef.current?.state === "recording") {
      recorderRef.current.stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      setError("Voice recording is not supported by this browser.");
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      const recordingType = ["audio/webm;codecs=opus", "audio/mp4", "audio/webm"]
        .find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, recordingType ? { mimeType: recordingType } : undefined);
      recorderRef.current = recorder;
      recordingChunksRef.current = [];
      recorder.addEventListener("dataavailable", (event) => {
        if (event.data.size) recordingChunksRef.current.push(event.data);
      });
      recorder.addEventListener("stop", () => {
        window.clearTimeout(recordingTimerRef.current);
        window.clearInterval(recordingIntervalRef.current);
        stream.getTracks().forEach((track) => track.stop());
        mediaStreamRef.current = null;
        recorderRef.current = null;
        if (!mountedRef.current) return;
        setRecording(false);
        const type = (recorder.mimeType || "audio/webm").split(";")[0];
        const extension = type.includes("mp4") ? "m4a" : "webm";
        const file = new File(recordingChunksRef.current, `voice-message.${extension}`, { type });
        void prepareAttachment(file);
      });
      recorder.start();
      setRecording(true);
      setRecordingSeconds(0);
      const startedAt = Date.now();
      recordingIntervalRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000);
        setRecordingSeconds(elapsed);
      }, 1000);
      recordingTimerRef.current = window.setTimeout(() => {
        if (recorder.state === "recording") recorder.stop();
      }, 60_000);
    } catch (requestError) {
      mediaStreamRef.current?.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
      setError(requestError.message || "Could not access your microphone.");
    }
  };

  return <div className={`messages-panel ${hasSelection ? "has-selection" : ""}`}>
    <aside className="conversation-list">
      <div className="conversation-list-heading"><div><p className="eyebrow">YOUR INBOX</p><h2>Conversations</h2></div><span>{visibleConversations.length}</span></div>
      {loading && !visibleConversations.length ? <p className="messages-list-empty">Loading messages…</p> : visibleConversations.length ? visibleConversations.map((conversation) => <button type="button" className={`conversation-item ${selected.otherUserId === conversation.otherUserId && selected.productId === conversation.productId ? "active" : ""}`} key={conversation.key} onClick={() => openConversation(conversation)}>
        <span className="conversation-avatar">{conversation.productTitle?.[0]?.toUpperCase() || conversation.otherName?.[0]?.toUpperCase() || "S"}</span>
        <span className="conversation-copy"><strong title={conversation.productTitle || "Listing conversation"}>{conversation.productTitle || "Listing conversation"}</strong><small className="conversation-person">with {conversation.otherName}</small><small className="conversation-preview">{messagePreview(conversation.lastMessage)}</small></span>
        {conversation.unread > 0 && <span className="conversation-unread">{conversation.unread}</span>}
      </button>) : <div className="messages-list-empty"><span className="messages-empty-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20 11.5a7.5 7.5 0 0 1-8 7.5 8.8 8.8 0 0 1-3.5-.7L4 20l1.2-3.5A7.2 7.2 0 0 1 4 12c0-4.1 3.6-7.5 8-7.5s8 3.1 8 7z" /><path d="M8.5 12h.01M12 12h.01M15.5 12h.01" /></svg></span><h3>No chats yet</h3><p>Open a listing and ask the seller a question.</p><Link className="button button-secondary" to="/app/marketplace">Browse items</Link></div>}
    </aside>

    <section className="message-thread" aria-label="Message conversation">
      {hasSelection ? <>
        <header className="message-thread-header">
          <button className="message-thread-back" type="button" onClick={closeConversation} aria-label="Back to conversations"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6M9 12h11" /></svg></button>
          <span className="message-thread-avatar" aria-hidden="true">{otherName[0]?.toUpperCase() || "S"}</span>
          <div><strong>{otherName}</strong><small>About {productTitle}</small></div>
        </header>
        {error && <p className="form-notice" role="alert">{error}</p>}
        <div className="message-thread-body">
          {thread.length ? thread.map((message) => <article className={`message-bubble ${String(message.senderId) === String(profile.id) ? "sent" : "received"}`} key={message.messageId}>
            {message.body && <p>{message.body}</p>}
            {message.attachment && <MessageAttachment message={message} />}
            <small>{new Date(message.createdAt).toLocaleString("en-PH", { dateStyle: "medium", timeStyle: "short" })}</small>
          </article>) : <p className="message-thread-empty">Start the conversation with a question about this listing.</p>}
        </div>
        <form className="message-composer" onSubmit={submit}>
          <div className="message-composer-tools">
            <input ref={imageInputRef} className="message-file-input" type="file" accept="image/jpeg,image/png,image/gif,image/webp" aria-label="Choose image" onChange={(event) => { void prepareAttachment(event.target.files?.[0]); event.target.value = ""; }} />
            <button type="button" className="message-tool-button" aria-label="Attach image" title="Attach image" disabled={sending || recording} onClick={() => imageInputRef.current?.click()}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="8.5" cy="9" r="1.5" /><path d="m21 15-5-5L5 20" /></svg></button>
            <input ref={videoInputRef} className="message-file-input" type="file" accept="video/mp4,video/webm,video/quicktime" aria-label="Choose video" onChange={(event) => { void prepareAttachment(event.target.files?.[0]); event.target.value = ""; }} />
            <button type="button" className="message-tool-button" aria-label="Attach video" title="Attach video" disabled={sending || recording} onClick={() => videoInputRef.current?.click()}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="13" height="14" rx="2" /><path d="m16 10 5-3v10l-5-3z" /></svg></button>
            <button type="button" className={`message-tool-button ${recording ? "recording" : ""}`} aria-label={recording ? "Stop recording" : "Record voice message"} title={recording ? `Stop recording (${recordingSeconds}s)` : "Record voice message"} disabled={sending} onClick={toggleVoiceRecording}><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="3" width="6" height="12" rx="3" /><path d="M5 11a7 7 0 0 0 14 0M12 18v3m-4 0h8" /></svg></button>
          </div>
          <div className="message-composer-input">
            {pendingAttachment && <div className="message-attachment-pending"><span>{pendingAttachment.name}</span><button type="button" aria-label="Remove attachment" onClick={() => setPendingAttachment(null)}>×</button></div>}
            {recording && <small className="message-recording-status">Recording voice message… {recordingSeconds}s</small>}
            <input value={draft} onChange={(event) => setDraft(event.target.value)} maxLength={2000} placeholder="Write a message…" aria-label="Write a message" />
          </div>
          <button className="button button-primary" type="submit" disabled={(!draft.trim() && !pendingAttachment) || sending || recording} aria-label={sending ? "Sending message" : "Send message"}>{sending ? "Sending…" : <><span>Send</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 14-7-4 14-3-6-7-1ZM12 13l7-8" /></svg></>}</button>
        </form>
      </> : <div className="empty-state messages-empty"><span className="messages-empty-mark" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M20 11.5a7.5 7.5 0 0 1-8 7.5 8.8 8.8 0 0 1-3.5-.7L4 20l1.2-3.5A7.2 7.2 0 0 1 4 12c0-4.1 3.6-7.5 8-7.5s8 3.1 8 7z" /><path d="M8.5 12h.01M12 12h.01M15.5 12h.01" /></svg></span><h2>Pick a chat</h2><p>Choose someone from the list, or start from one of their listings.</p></div>}
    </section>
  </div>;
}
