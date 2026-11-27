'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
    Search, Send, Paperclip, Image as ImageIcon, FileText, Check, CheckCheck,
    MessageSquare, User, Shield, Briefcase, Loader2, X, Download, Circle
} from 'lucide-react';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { toast } from 'sonner';
import { useAppSelector } from '@/store/hooks';
import directChatService, { ConversationRecord, DirectMessageRecord, ChatMedia } from '@/services/directChatService';
import { getAvatarUrl, getInitials } from '@/utils/avatarUtils';
import { playSound } from '@/utils/sound';

export default function DirectChatView() {
    const currentUser = useAppSelector((state) => state.auth.user);

    const [conversations, setConversations] = useState<ConversationRecord[]>([]);
    const [selectedUser, setSelectedUser] = useState<any | null>(null);
    const [messages, setMessages] = useState<DirectMessageRecord[]>([]);
    const [textInput, setTextInput] = useState('');
    const [mediaList, setMediaList] = useState<ChatMedia[]>([]);

    const [isConversationsLoading, setIsConversationsLoading] = useState(true);
    const [isMessagesLoading, setIsMessagesLoading] = useState(false);
    const [isSending, setIsSending] = useState(false);

    const [searchTerm, setSearchTerm] = useState('');
    const [roleFilter, setRoleFilter] = useState<'all' | 'hr' | 'employee'>('all');

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Scroll chat to bottom
    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    // Load conversation list
    const fetchConversations = async (silent = false) => {
        if (!silent) setIsConversationsLoading(true);
        try {
            const data = await directChatService.getConversations();
            setConversations(data);

            // Auto select first contact if none selected
            if (!selectedUser && data.length > 0) {
                setSelectedUser(data[0].user);
            }
        } catch (error) {
            console.error('Failed to load conversations:', error);
        } finally {
            if (!silent) setIsConversationsLoading(false);
        }
    };

    // Load message history for selected user
    const fetchMessages = async (userId: string, silent = false) => {
        if (!silent) setIsMessagesLoading(true);
        try {
            const data = await directChatService.getMessages(userId);
            setMessages(data);
            if (!silent) {
                setTimeout(scrollToBottom, 100);
            }
        } catch (error) {
            console.error('Failed to load messages:', error);
        } finally {
            if (!silent) setIsMessagesLoading(false);
        }
    };

    useEffect(() => {
        fetchConversations();
    }, []);

    useEffect(() => {
        if (selectedUser) {
            const targetId = selectedUser.id || selectedUser._id;
            fetchMessages(targetId);
        }
    }, [selectedUser]);

    // Live polling interval for real-time delivery
    useEffect(() => {
        const interval = setInterval(() => {
            fetchConversations(true);
            if (selectedUser) {
                const targetId = selectedUser.id || selectedUser._id;
                fetchMessages(targetId, true);
            }
        }, 3000);
        return () => clearInterval(interval);
    }, [selectedUser]);

    // File upload handler
    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;

        Array.from(files).forEach((file) => {
            if (file.size > 10 * 1024 * 1024) {
                toast.error(`File ${file.name} exceeds 10MB limit.`);
                return;
            }

            const reader = new FileReader();
            reader.onload = () => {
                const resultUrl = reader.result as string;
                const isImg = file.type.startsWith('image/');
                const isVid = file.type.startsWith('video/');
                const isAud = file.type.startsWith('audio/');

                let fType: 'image' | 'video' | 'document' | 'audio' = 'document';
                if (isImg) fType = 'image';
                else if (isVid) fType = 'video';
                else if (isAud) fType = 'audio';

                setMediaList((prev) => [
                    ...prev,
                    {
                        url: resultUrl,
                        fileType: fType,
                        fileName: file.name
                    }
                ]);
            };
            reader.readAsDataURL(file);
        });

        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleSendMessage = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!selectedUser) return;
        if (!textInput.trim() && mediaList.length === 0) return;

        const targetId = selectedUser.id || selectedUser._id;
        setIsSending(true);
        playSound.click();

        try {
            const newMsg = await directChatService.sendMessage({
                receiverId: targetId,
                text: textInput.trim(),
                media: mediaList
            });

            setMessages((prev) => [...prev, newMsg]);
            setTextInput('');
            setMediaList([]);
            setTimeout(scrollToBottom, 100);
            fetchConversations(true);
        } catch (error: any) {
            toast.error(error?.response?.data?.message || 'Failed to send message.');
        } finally {
            setIsSending(false);
        }
    };

    // Filter conversations by search and role
    const filteredConversations = useMemo(() => {
        return conversations.filter((conv) => {
            const nameMatch = conv.user.name.toLowerCase().includes(searchTerm.toLowerCase());
            const emailMatch = conv.user.email.toLowerCase().includes(searchTerm.toLowerCase());
            const roleStr = (conv.user.role || '').toLowerCase();

            let roleMatch = true;
            if (roleFilter === 'hr') {
                roleMatch = ['hr', 'admin', 'superadmin'].includes(roleStr);
            } else if (roleFilter === 'employee') {
                roleMatch = roleStr === 'employee';
            }

            return (nameMatch || emailMatch) && roleMatch;
        });
    }, [conversations, searchTerm, roleFilter]);

    const activeUserRole = (currentUser?.role || 'employee').toLowerCase();
    const isHrOrAdmin = ['hr', 'admin', 'superadmin'].includes(activeUserRole);

    return (
        <div className="h-[calc(100vh-6rem)] max-w-7xl mx-auto flex flex-col md:flex-row gap-4 animate-in fade-in duration-300">
            {/* Left Contact Sidebar */}
            <Card className="w-full md:w-80 lg:w-96 flex flex-col border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-sm transition-colors shrink-0 overflow-hidden">
                {/* Header & Role Switcher */}
                <div className="p-4 border-b border-gray-100 dark:border-gray-800 space-y-3">
                    <div className="flex items-center justify-between">
                        <h2 className="text-base font-bold text-gray-900 dark:text-gray-100 flex items-center gap-2">
                            <MessageSquare size={18} className="text-[#6D5DFD]" />
                            Direct Messages
                        </h2>
                        <span className="text-[10px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded bg-blue-50 dark:bg-blue-950/60 text-[#6D5DFD] dark:text-[#8B7BFF]">
                            {isHrOrAdmin ? 'HR Mode' : 'Employee Mode'}
                        </span>
                    </div>

                    {/* Role Filter Tabs */}
                    <div className="flex bg-gray-100 dark:bg-gray-800 p-1 rounded-xl text-xs font-semibold">
                        <button
                            onClick={() => setRoleFilter('all')}
                            className={`flex-1 py-1 rounded-lg transition-all ${
                                roleFilter === 'all'
                                    ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-sm'
                                    : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
                            }`}
                        >
                            All
                        </button>
                        <button
                            onClick={() => setRoleFilter('hr')}
                            className={`flex-1 py-1 rounded-lg transition-all ${
                                roleFilter === 'hr'
                                    ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-sm'
                                    : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
                            }`}
                        >
                            HR & Admin
                        </button>
                        <button
                            onClick={() => setRoleFilter('employee')}
                            className={`flex-1 py-1 rounded-lg transition-all ${
                                roleFilter === 'employee'
                                    ? 'bg-white dark:bg-gray-900 text-gray-900 dark:text-gray-100 shadow-sm'
                                    : 'text-gray-500 hover:text-gray-700 dark:hover:text-gray-300'
                            }`}
                        >
                            Employees
                        </button>
                    </div>

                    {/* Search Bar */}
                    <div className="relative">
                        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
                        <Input
                            placeholder="Search contacts..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="pl-8 text-xs text-gray-900 dark:text-gray-100 bg-gray-50 dark:bg-gray-950 border-gray-200 dark:border-gray-800"
                        />
                    </div>
                </div>

                {/* Contacts List */}
                <div className="flex-1 overflow-y-auto divide-y divide-gray-100 dark:divide-gray-800/60">
                    {isConversationsLoading ? (
                        <div className="p-8 text-center text-xs text-gray-500 flex items-center justify-center gap-2">
                            <Loader2 size={16} className="animate-spin text-[#6D5DFD]" /> Loading contacts...
                        </div>
                    ) : filteredConversations.length === 0 ? (
                        <div className="p-8 text-center text-xs text-gray-500 dark:text-gray-400">
                            No contacts found matching search query.
                        </div>
                    ) : (
                        filteredConversations.map((conv) => {
                            const isSelected = selectedUser && (selectedUser.id === conv.user.id || selectedUser._id === conv.user.id);
                            const roleLower = (conv.user.role || '').toLowerCase();
                            const isHrRole = ['hr', 'admin', 'superadmin'].includes(roleLower);

                            return (
                                <div
                                    key={conv.user.id}
                                    onClick={() => {
                                        setSelectedUser(conv.user);
                                        directChatService.markAsRead(conv.user.id);
                                    }}
                                    className={`p-3.5 flex items-center justify-between cursor-pointer transition-all ${
                                        isSelected
                                            ? 'bg-blue-50/70 dark:bg-blue-950/40 border-l-4 border-[#6D5DFD]'
                                            : 'hover:bg-gray-50 dark:hover:bg-gray-800/50'
                                    }`}
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="relative shrink-0">
                                            {conv.user.avatar ? (
                                                <img
                                                    src={getAvatarUrl(conv.user.avatar) || ''}
                                                    alt={conv.user.name}
                                                    className="w-10 h-10 rounded-full object-cover border border-gray-200 dark:border-gray-700"
                                                    onError={(e) => (e.currentTarget.style.display = 'none')}
                                                />
                                            ) : (
                                                <div className="w-10 h-10 rounded-full bg-gray-200 dark:bg-gray-800 flex items-center justify-center text-xs font-bold text-gray-600 dark:text-gray-300">
                                                    {getInitials(conv.user.name)}
                                                </div>
                                            )}
                                            <Circle size={10} className="absolute bottom-0 right-0 fill-emerald-500 text-white dark:text-gray-900" />
                                        </div>

                                        <div className="min-w-0">
                                            <div className="flex items-center gap-1.5">
                                                <p className="text-xs font-bold text-gray-900 dark:text-gray-100 truncate">
                                                    {conv.user.name}
                                                </p>
                                                <span className={`text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded shrink-0 ${
                                                    isHrRole
                                                        ? 'bg-purple-100 dark:bg-purple-950 text-purple-700 dark:text-purple-300'
                                                        : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400'
                                                }`}>
                                                    {conv.user.role}
                                                </span>
                                            </div>
                                            <p className="text-[11px] text-gray-500 dark:text-gray-400 truncate mt-0.5">
                                                {conv.latestMessage
                                                    ? (conv.latestMessage.media && conv.latestMessage.media.length > 0
                                                        ? '📷 Media attachment'
                                                        : conv.latestMessage.text)
                                                    : 'Start a conversation...'}
                                            </p>
                                        </div>
                                    </div>

                                    {/* Unread Counter Badge */}
                                    {conv.unreadCount > 0 && (
                                        <span className="shrink-0 w-5 h-5 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center shadow-sm">
                                            {conv.unreadCount}
                                        </span>
                                    )}
                                </div>
                            );
                        })
                    )}
                </div>
            </Card>

            {/* Right Chat Main Window */}
            <Card className="flex-1 flex flex-col border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-900 shadow-sm transition-colors overflow-hidden">
                {selectedUser ? (
                    <>
                        {/* Top Bar Header */}
                        <div className="p-4 border-b border-gray-100 dark:border-gray-800 flex items-center justify-between bg-gray-50/50 dark:bg-gray-950/40">
                            <div className="flex items-center gap-3">
                                {selectedUser.avatar ? (
                                    <img
                                        src={getAvatarUrl(selectedUser.avatar) || ''}
                                        alt={selectedUser.name}
                                        className="w-10 h-10 rounded-full object-cover border border-gray-200 dark:border-gray-700"
                                        onError={(e) => (e.currentTarget.style.display = 'none')}
                                    />
                                ) : (
                                    <div className="w-10 h-10 rounded-full bg-gray-200 dark:bg-gray-800 flex items-center justify-center text-xs font-bold text-gray-600 dark:text-gray-300">
                                        {getInitials(selectedUser.name)}
                                    </div>
                                )}
                                <div>
                                    <div className="flex items-center gap-2">
                                        <h3 className="text-sm font-bold text-gray-900 dark:text-gray-100">
                                            {selectedUser.name}
                                        </h3>
                                        <span className="text-[10px] font-extrabold uppercase px-2 py-0.5 rounded bg-blue-100/70 dark:bg-blue-950 text-blue-700 dark:text-blue-300">
                                            {selectedUser.role}
                                        </span>
                                    </div>
                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                        {selectedUser.email}
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Message Stream */}
                        <div className="flex-1 p-4 overflow-y-auto space-y-4 bg-gray-50/30 dark:bg-gray-950/20">
                            {isMessagesLoading ? (
                                <div className="py-20 text-center text-xs text-gray-500 flex items-center justify-center gap-2">
                                    <Loader2 size={16} className="animate-spin text-[#6D5DFD]" /> Loading messages...
                                </div>
                            ) : messages.length === 0 ? (
                                <div className="py-20 text-center text-xs text-gray-400 dark:text-gray-500 space-y-2">
                                    <MessageSquare size={32} className="mx-auto text-gray-300 dark:text-gray-700" />
                                    <p className="font-semibold text-gray-600 dark:text-gray-300">No message history yet.</p>
                                    <p>Send a message or media attachment below to start chatting.</p>
                                </div>
                            ) : (
                                messages.map((msg) => {
                                    const senderId = typeof msg.sender === 'object' ? (msg.sender._id || msg.sender.id) : msg.sender;
                                    const currentUserIdStr = String(currentUser?.id || currentUser?._id);
                                    const isMine = String(senderId) === currentUserIdStr;

                                    const msgTime = new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

                                    return (
                                        <div
                                            key={msg._id || msg.id}
                                            className={`flex flex-col ${isMine ? 'items-end' : 'items-start'}`}
                                        >
                                            <div
                                                className={`max-w-[75%] p-3.5 rounded-2xl shadow-sm space-y-2 text-xs transition-all ${
                                                    isMine
                                                        ? 'bg-[#6D5DFD] text-white rounded-br-none'
                                                        : 'bg-white dark:bg-gray-800 text-gray-900 dark:text-gray-100 border border-gray-200 dark:border-gray-700 rounded-bl-none'
                                                }`}
                                            >
                                                {/* Text content */}
                                                {msg.text && <p className="leading-relaxed whitespace-pre-wrap font-medium">{msg.text}</p>}

                                                {/* Media attachments */}
                                                {msg.media && msg.media.length > 0 && (
                                                    <div className="space-y-2 pt-1">
                                                        {msg.media.map((item, idx) => (
                                                            <div key={idx} className="rounded-xl overflow-hidden border border-black/10 dark:border-white/10">
                                                                {item.fileType === 'image' ? (
                                                                    <img
                                                                        src={item.url}
                                                                        alt="attachment"
                                                                        className="max-h-60 w-full object-cover rounded-lg"
                                                                    />
                                                                ) : (
                                                                    <a
                                                                        href={item.url}
                                                                        download={item.fileName || 'attachment'}
                                                                        target="_blank"
                                                                        rel="noreferrer"
                                                                        className={`flex items-center gap-2.5 p-2.5 rounded-lg text-xs font-semibold transition-all ${
                                                                            isMine
                                                                                ? 'bg-white/10 hover:bg-white/20 text-white'
                                                                                : 'bg-gray-100 dark:bg-gray-700 text-gray-800 dark:text-gray-200'
                                                                        }`}
                                                                    >
                                                                        <FileText size={16} />
                                                                        <span className="truncate flex-1">{item.fileName || 'Attachment Document'}</span>
                                                                        <Download size={14} />
                                                                    </a>
                                                                )}
                                                            </div>
                                                        ))}
                                                    </div>
                                                )}

                                                <div className={`flex items-center justify-end gap-1 text-[10px] mt-1 ${isMine ? 'text-white/70' : 'text-gray-400'}`}>
                                                    <span>{msgTime}</span>
                                                    {isMine && (
                                                        msg.read ? <CheckCheck size={12} className="text-emerald-300" /> : <Check size={12} />
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                            <div ref={messagesEndRef} />
                        </div>

                        {/* File Preview Banner */}
                        {mediaList.length > 0 && (
                            <div className="px-4 py-2 bg-gray-100 dark:bg-gray-800 border-t border-gray-200 dark:border-gray-700 flex items-center gap-3 overflow-x-auto">
                                <span className="text-xs font-bold text-gray-500 dark:text-gray-400">Attachments:</span>
                                {mediaList.map((item, idx) => (
                                    <div key={idx} className="relative group bg-white dark:bg-gray-900 border border-gray-300 dark:border-gray-700 px-2.5 py-1 rounded-lg flex items-center gap-2 text-xs shrink-0 shadow-sm">
                                        {item.fileType === 'image' ? <ImageIcon size={14} className="text-blue-500" /> : <FileText size={14} className="text-purple-500" />}
                                        <span className="max-w-[120px] truncate text-gray-800 dark:text-gray-200 font-semibold">{item.fileName}</span>
                                        <button
                                            type="button"
                                            onClick={() => setMediaList(prev => prev.filter((_, i) => i !== idx))}
                                            className="text-gray-400 hover:text-red-500 p-0.5"
                                        >
                                            <X size={12} />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Input Controls */}
                        <form onSubmit={handleSendMessage} className="p-3 border-t border-gray-100 dark:border-gray-800 flex items-center gap-2 bg-white dark:bg-gray-900">
                            <input
                                type="file"
                                ref={fileInputRef}
                                onChange={handleFileUpload}
                                multiple
                                className="hidden"
                            />
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => fileInputRef.current?.click()}
                                className="p-2 text-gray-500 hover:text-[#6D5DFD] dark:hover:text-[#8B7BFF]"
                                title="Attach media or files"
                            >
                                <Paperclip size={18} />
                            </Button>

                            <Input
                                placeholder="Type a message..."
                                value={textInput}
                                onChange={(e) => setTextInput(e.target.value)}
                                className="flex-1 text-xs text-gray-900 dark:text-gray-100 bg-gray-50 dark:bg-gray-950 border-gray-200 dark:border-gray-800"
                            />

                            <Button
                                type="submit"
                                disabled={isSending || (!textInput.trim() && mediaList.length === 0)}
                                className="bg-[#6D5DFD] hover:bg-[#5b4eed] text-white font-bold text-xs h-9 px-4 gap-1.5 shadow-md shrink-0"
                            >
                                {isSending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
                                Send
                            </Button>
                        </form>
                    </>
                ) : (
                    <div className="flex-1 flex flex-col items-center justify-center p-8 text-center text-gray-400 dark:text-gray-500">
                        <MessageSquare size={48} className="text-gray-300 dark:text-gray-700 mb-3" />
                        <h3 className="font-bold text-gray-700 dark:text-gray-300 text-sm">Select a Contact</h3>
                        <p className="text-xs text-gray-500 mt-1 max-w-sm">
                            Choose an HR representative or employee from the left panel to start real-time messaging.
                        </p>
                    </div>
                )}
            </Card>
        </div>
    );
}
