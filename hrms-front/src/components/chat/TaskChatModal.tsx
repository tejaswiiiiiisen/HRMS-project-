'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
    Send, Paperclip, Image as ImageIcon, FileText, Check, CheckCheck,
    X, Download, Loader2, MessageSquare, Share2, Sparkles, User, Briefcase, Users, Video
} from 'lucide-react';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { toast } from 'sonner';
import { useAppSelector } from '@/store/hooks';
import directChatService, { DirectMessageRecord, ChatMedia } from '@/services/directChatService';
import projectChatService from '@/services/projectChatService';
import { getAvatarUrl, getInitials } from '@/utils/avatarUtils';
import { playSound } from '@/utils/sound';
import { cn } from '@/utils/cn';

export interface TaskChatEmployee {
    id: string;
    _id?: string;
    name: string;
    email?: string;
    avatar?: string | null;
    role?: string;
}

export interface TaskChatTaskContext {
    id?: string;
    projectId?: string;
    title?: string;
    status?: string;
    priority?: string;
    dueDate?: string;
}

interface TaskChatModalProps {
    isOpen: boolean;
    onClose: () => void;
    employee: TaskChatEmployee | null;
    task?: TaskChatTaskContext | null;
    projectId?: string;
    teamMembers?: TaskChatEmployee[];
    onSelectEmployee?: (emp: TaskChatEmployee) => void;
}

export default function TaskChatModal({
    isOpen,
    onClose,
    employee,
    task,
    projectId,
    teamMembers = [],
    onSelectEmployee
}: TaskChatModalProps) {
    const currentUser = useAppSelector((state) => state.auth.user);
    
    // Chat Mode: 'group' (all team & HR) vs 'direct' (1-on-1)
    const [chatMode, setChatMode] = useState<'group' | 'direct'>('group');
    
    const [selectedEmp, setSelectedEmp] = useState<TaskChatEmployee | null>(employee);
    const [messages, setMessages] = useState<DirectMessageRecord[]>([]);
    const [textInput, setTextInput] = useState('');
    const [mediaList, setMediaList] = useState<ChatMedia[]>([]);
    
    const [isLoadingMessages, setIsLoadingMessages] = useState(false);
    const [isSending, setIsSending] = useState(false);
    const [previewImage, setPreviewImage] = useState<string | null>(null);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const imageInputRef = useRef<HTMLInputElement>(null);
    const videoInputRef = useRef<HTMLInputElement>(null);

    const currentUserIdStr = currentUser?.id || (currentUser as any)?._id;
    const activeProjectId = projectId || task?.projectId || (teamMembers.length > 0 ? 'default_project' : '');

    // Resolve direct target recipient
    useEffect(() => {
        if (!isOpen) return;

        let target = employee;
        const targetId = target?.id || target?._id;

        if (!target || (targetId && String(targetId) === String(currentUserIdStr))) {
            const hrOrManager = teamMembers.find(
                (m) => ['hr', 'admin', 'manager', 'superadmin'].includes((m.role || '').toLowerCase()) && String(m.id || m._id) !== String(currentUserIdStr)
            ) || teamMembers.find(
                (m) => String(m.id || m._id) !== String(currentUserIdStr)
            );

            if (hrOrManager) {
                target = hrOrManager;
            }
        }

        if (!target || String(target.id || target._id) === String(currentUserIdStr)) {
            const alternative = teamMembers.find((m) => String(m.id || m._id) !== String(currentUserIdStr));
            if (alternative) target = alternative;
        }

        setSelectedEmp(target || null);
    }, [employee, isOpen, currentUserIdStr, teamMembers]);

    const targetUserId = selectedEmp?.id || selectedEmp?._id;

    const scrollToBottom = () => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    };

    // Fetch messages (Group vs Direct)
    const fetchMessages = async (silent = false) => {
        if (!silent) setIsLoadingMessages(true);
        try {
            if (chatMode === 'group') {
                if (activeProjectId) {
                    const groupMsgs = await projectChatService.getProjectMessages(activeProjectId, task?.id);
                    setMessages(groupMsgs);
                }
            } else if (targetUserId) {
                const directMsgs = await directChatService.getMessages(targetUserId);
                setMessages(directMsgs);
            }
            if (!silent) {
                setTimeout(scrollToBottom, 100);
            }
        } catch (error) {
            console.error('Failed to load chat messages:', error);
        } finally {
            if (!silent) setIsLoadingMessages(false);
        }
    };

    useEffect(() => {
        if (isOpen) {
            fetchMessages();
        } else {
            setMessages([]);
            setMediaList([]);
            setTextInput('');
        }
    }, [isOpen, chatMode, targetUserId, activeProjectId, task?.id]);

    // Live polling interval for real-time delivery
    useEffect(() => {
        if (!isOpen) return;
        const interval = setInterval(() => {
            fetchMessages(true);
        }, 2500);
        return () => clearInterval(interval);
    }, [isOpen, chatMode, targetUserId, activeProjectId, task?.id]);

    // Handle File Uploads (Images, Documents, Audio, Video)
    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>, preferredType?: 'image' | 'video' | 'document') => {
        const files = e.target.files;
        if (!files || files.length === 0) return;

        Array.from(files).forEach((file) => {
            if (file.size > 50 * 1024 * 1024) {
                toast.error(`File ${file.name} exceeds 50MB limit.`);
                return;
            }

            const reader = new FileReader();
            reader.onload = () => {
                const resultUrl = reader.result as string;
                const isImg = file.type.startsWith('image/');
                const isVid = file.type.startsWith('video/');
                const isAud = file.type.startsWith('audio/');

                let fType: 'image' | 'video' | 'document' | 'audio' = preferredType || 'document';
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

        e.target.value = '';
    };

    const handleSendMessage = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!textInput.trim() && mediaList.length === 0) return;

        setIsSending(true);
        playSound.click();

        try {
            let newMsg: DirectMessageRecord;
            if (chatMode === 'group') {
                if (!activeProjectId) {
                    toast.error('Project reference is required for group chat.');
                    setIsSending(false);
                    return;
                }
                newMsg = await projectChatService.sendProjectMessage({
                    projectId: activeProjectId,
                    taskId: task?.id,
                    text: textInput.trim(),
                    media: mediaList
                });
            } else {
                if (!targetUserId) {
                    toast.error('Please select an employee to send direct message.');
                    setIsSending(false);
                    return;
                }
                newMsg = await directChatService.sendMessage({
                    receiverId: targetUserId,
                    text: textInput.trim(),
                    media: mediaList
                });
            }

            setMessages((prev) => [...prev, newMsg]);
            setTextInput('');
            setMediaList([]);
            setTimeout(scrollToBottom, 100);
        } catch (error: any) {
            toast.error(error?.response?.data?.message || 'Failed to send message.');
        } finally {
            setIsSending(false);
        }
    };

    // Quick action: share task info into chat
    const handleShareTaskContext = () => {
        if (!task) return;
        const taskMsg = `📋 Task Reference: "${task.title || 'Task'}"\nStatus: ${task.status || 'N/A'} | Priority: ${task.priority || 'Medium'}${task.dueDate ? ` | Due: ${task.dueDate}` : ''}`;
        setTextInput((prev) => (prev ? `${prev}\n\n${taskMsg}` : taskMsg));
        toast.info('Task details added to chat input.');
    };

    const getRoleBadgeColor = (roleStr?: string) => {
        const r = (roleStr || '').toLowerCase();
        if (['hr', 'admin', 'superadmin'].includes(r)) {
            return 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300 border-purple-200 dark:border-purple-800';
        }
        if (r === 'manager') {
            return 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border-blue-200 dark:border-blue-800';
        }
        return 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800';
    };

    return (
        <Modal
            isOpen={isOpen}
            onClose={onClose}
            title={
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-full bg-blue-100 dark:bg-blue-900/40 text-blue-600 dark:text-blue-400 flex items-center justify-center font-bold text-sm">
                        {chatMode === 'group' ? <Users size={18} /> : <MessageSquare size={18} />}
                    </div>
                    <div>
                        <h3 className="text-base font-bold text-gray-900 dark:text-gray-100 leading-tight">
                            {chatMode === 'group' ? 'Team & HR Group Chat' : 'Direct Employee Message'}
                        </h3>
                        <p className="text-xs text-gray-500 dark:text-gray-400">
                            {chatMode === 'group' ? 'Visible to all employees, managers & HR in project' : 'Private 1-on-1 message'}
                        </p>
                    </div>
                </div>
            }
            className="max-w-2xl w-full p-0 overflow-hidden"
        >
            <div className="flex flex-col h-[600px] max-h-[80vh] bg-gray-50/50 dark:bg-gray-950">
                {/* Chat Mode Switcher Tabs */}
                <div className="bg-gray-100 dark:bg-gray-900 p-1 border-b border-gray-200 dark:border-gray-800 flex text-xs font-bold shrink-0">
                    <button
                        type="button"
                        onClick={() => setChatMode('group')}
                        className={cn(
                            "flex-1 py-1.5 rounded-lg flex items-center justify-center gap-2 transition-all",
                            chatMode === 'group'
                                ? "bg-white dark:bg-gray-950 text-blue-600 dark:text-blue-400 shadow-sm"
                                : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                        )}
                    >
                        <Users size={14} />
                        Group Discussion (All Team & HR)
                    </button>
                    <button
                        type="button"
                        onClick={() => setChatMode('direct')}
                        className={cn(
                            "flex-1 py-1.5 rounded-lg flex items-center justify-center gap-2 transition-all",
                            chatMode === 'direct'
                                ? "bg-white dark:bg-gray-950 text-blue-600 dark:text-blue-400 shadow-sm"
                                : "text-gray-500 dark:text-gray-400 hover:text-gray-700 dark:hover:text-gray-200"
                        )}
                    >
                        <MessageSquare size={14} />
                        1-on-1 Direct Message
                    </button>
                </div>

                {/* Sub-Header: Contacts / Info Bar */}
                <div className="p-3.5 bg-white dark:bg-gray-900 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between gap-3 shrink-0">
                    {chatMode === 'group' ? (
                        <div className="flex items-center gap-3">
                            <div className="flex -space-x-2 overflow-hidden">
                                {teamMembers.slice(0, 4).map((m, idx) => (
                                    <div key={idx} className="w-8 h-8 rounded-full border-2 border-white dark:border-gray-900 bg-blue-100 text-blue-700 font-bold text-xs flex items-center justify-center">
                                        {m.avatar ? <img src={m.avatar} alt={m.name} className="w-full h-full rounded-full object-cover" /> : getInitials(m.name)}
                                    </div>
                                ))}
                            </div>
                            <div>
                                <h4 className="text-xs font-bold text-gray-900 dark:text-gray-100 flex items-center gap-1.5">
                                    Project Group Discussion
                                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300 font-extrabold uppercase">Live</span>
                                </h4>
                                <p className="text-[11px] text-gray-500 dark:text-gray-400">
                                    {teamMembers.length} team member{teamMembers.length > 1 ? 's' : ''} & HR joined
                                </p>
                            </div>
                        </div>
                    ) : (
                        <div className="flex items-center gap-3 min-w-0">
                            {selectedEmp?.avatar ? (
                                <img
                                    src={selectedEmp.avatar}
                                    alt={selectedEmp.name}
                                    className="w-10 h-10 rounded-full object-cover border border-gray-200 dark:border-gray-700 shrink-0"
                                />
                            ) : (
                                <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-blue-600 to-indigo-600 text-white font-bold text-sm flex items-center justify-center shrink-0">
                                    {getInitials(selectedEmp?.name || 'User')}
                                </div>
                            )}
                            <div className="min-w-0">
                                {teamMembers.filter(m => String(m.id || m._id) !== String(currentUserIdStr)).length > 1 ? (
                                    <select
                                        value={targetUserId || ''}
                                        onChange={(e) => {
                                            const found = teamMembers.find(m => String(m.id || m._id) === String(e.target.value));
                                            if (found) {
                                                setSelectedEmp(found);
                                                if (onSelectEmployee) onSelectEmployee(found);
                                            }
                                        }}
                                        className="text-sm font-bold text-gray-900 dark:text-gray-100 bg-transparent border border-gray-200 dark:border-gray-800 rounded-lg px-2 py-1 cursor-pointer focus:outline-none focus:ring-1 focus:ring-blue-500"
                                    >
                                        {teamMembers.filter(m => String(m.id || m._id) !== String(currentUserIdStr)).map((m) => (
                                            <option key={m.id || m._id} value={m.id || m._id} className="bg-white dark:bg-gray-900">
                                                {m.name} ({m.role || 'Member'})
                                            </option>
                                        ))}
                                    </select>
                                ) : (
                                    <h4 className="text-sm font-bold text-gray-900 dark:text-gray-100 truncate">
                                        {selectedEmp?.name || 'Select Contact'}
                                    </h4>
                                )}
                                <p className="text-xs text-gray-500 dark:text-gray-400 truncate flex items-center gap-1.5 mt-0.5">
                                    <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block animate-pulse"></span>
                                    {selectedEmp?.email || selectedEmp?.role || 'Team Member'}
                                </p>
                            </div>
                        </div>
                    )}

                    {task && (
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={handleShareTaskContext}
                            className="gap-1.5 text-xs text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900/50 hover:bg-blue-50 dark:hover:bg-blue-950/30 shrink-0 font-semibold"
                            title="Insert current task info into chat input"
                        >
                            <Share2 size={13} />
                            Share Task Info
                        </Button>
                    )}
                </div>

                {/* Task Context Banner */}
                {task?.title && (
                    <div className="px-4 py-2 bg-blue-50/80 dark:bg-blue-950/40 border-b border-blue-100 dark:border-blue-900/30 flex items-center justify-between text-xs text-blue-900 dark:text-blue-300 font-medium">
                        <span className="truncate">
                            📌 Task Discussion: <strong className="font-bold">{task.title}</strong>
                        </span>
                        {task.status && (
                            <span className="px-2 py-0.5 rounded bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 text-[10px] font-bold uppercase tracking-wider shrink-0 ml-2">
                                {task.status}
                            </span>
                        )}
                    </div>
                )}

                {/* Chat Messages List */}
                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                    {isLoadingMessages ? (
                        <div className="flex flex-col items-center justify-center h-full text-gray-400 dark:text-gray-500 gap-2">
                            <Loader2 className="w-6 h-6 animate-spin text-blue-600" />
                            <span className="text-xs">Loading messages...</span>
                        </div>
                    ) : messages.length === 0 ? (
                        <div className="flex flex-col items-center justify-center h-full text-gray-400 dark:text-gray-500 p-6 text-center">
                            <Users size={36} className="mb-2 opacity-50 text-blue-500" />
                            <p className="text-sm font-semibold text-gray-700 dark:text-gray-300">
                                {chatMode === 'group' ? 'No Group Messages Yet' : 'No Direct Messages Yet'}
                            </p>
                            <p className="text-xs text-gray-500">
                                {chatMode === 'group'
                                    ? 'Start the group discussion. All HR, managers, and employees in the project will see your message.'
                                    : `Start private conversation with ${selectedEmp?.name || 'employee'}.`}
                            </p>
                        </div>
                    ) : (
                        messages.map((msg) => {
                            const senderObj = typeof msg.sender === 'object' ? msg.sender : null;
                            const senderId = senderObj ? (senderObj._id || senderObj.id) : msg.sender;
                            const senderName = senderObj?.name || 'Team Member';
                            const senderRole = senderObj?.role || 'employee';
                            const senderAvatar = senderObj?.profile?.avatar || senderObj?.avatar;
                            
                            const isMe = String(senderId) === String(currentUserIdStr);

                            return (
                                <div
                                    key={msg._id || msg.id}
                                    className={cn('flex flex-col max-w-[85%]', isMe ? 'ml-auto items-end' : 'mr-auto items-start')}
                                >
                                    {/* Sender Header for Group Chat */}
                                    <div className="flex items-center gap-1.5 mb-1 px-1">
                                        {!isMe && (
                                            <div className="w-5 h-5 rounded-full bg-blue-100 text-blue-700 font-bold text-[10px] flex items-center justify-center overflow-hidden shrink-0">
                                                {senderAvatar ? <img src={senderAvatar} alt={senderName} className="w-full h-full object-cover" /> : getInitials(senderName)}
                                            </div>
                                        )}
                                        <span className="text-[11px] font-bold text-gray-700 dark:text-gray-300">
                                            {isMe ? 'You' : senderName}
                                        </span>
                                        <span className={cn('text-[9px] font-extrabold px-1.5 py-0.2 rounded border uppercase tracking-wider', getRoleBadgeColor(senderRole))}>
                                            {senderRole}
                                        </span>
                                    </div>

                                    {/* Message Bubble */}
                                    <div
                                        className={cn(
                                            'p-3 rounded-2xl text-xs sm:text-sm leading-relaxed shadow-sm transition-all break-words',
                                            isMe
                                                ? 'bg-blue-600 text-white rounded-br-none'
                                                : 'bg-white dark:bg-gray-900 border border-gray-100 dark:border-gray-800 text-gray-900 dark:text-gray-100 rounded-bl-none'
                                        )}
                                    >
                                        {msg.text && <p className="whitespace-pre-wrap">{msg.text}</p>}

                                        {/* Media / Attachment Rendering */}
                                        {msg.media && msg.media.length > 0 && (
                                            <div className="mt-2 space-y-2">
                                                {msg.media.map((med, idx) => (
                                                    <div key={idx} className="rounded-lg overflow-hidden">
                                                        {med.fileType === 'image' ? (
                                                            <div className="relative group cursor-pointer" onClick={() => setPreviewImage(med.url)}>
                                                                <img
                                                                    src={med.url}
                                                                    alt={med.fileName || 'Attachment'}
                                                                    className="max-h-48 rounded-lg object-cover border border-white/20"
                                                                />
                                                            </div>
                                                        ) : med.fileType === 'video' ? (
                                                            <video controls src={med.url} className="max-h-48 rounded-lg w-full" />
                                                        ) : med.fileType === 'audio' ? (
                                                            <audio controls src={med.url} className="w-full" />
                                                        ) : (
                                                            <a
                                                                href={med.url}
                                                                download={med.fileName || 'document'}
                                                                target="_blank"
                                                                rel="noopener noreferrer"
                                                                className={cn(
                                                                    'flex items-center gap-2 p-2 rounded-lg text-xs font-semibold underline-offset-2 hover:underline',
                                                                    isMe ? 'bg-blue-700/60 text-white' : 'bg-gray-100 dark:bg-gray-800 text-blue-600 dark:text-blue-400'
                                                                )}
                                                            >
                                                                <FileText size={16} />
                                                                <span className="truncate max-w-[180px]">{med.fileName || 'Attachment Document'}</span>
                                                                <Download size={14} className="ml-auto" />
                                                            </a>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    <div className="flex items-center gap-1 mt-1 px-1 text-[10px] text-gray-400">
                                        <span>
                                            {new Date(msg.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </span>
                                        {isMe && (
                                            msg.read ? <CheckCheck size={12} className="text-blue-500" /> : <Check size={12} />
                                        )}
                                    </div>
                                </div>
                            );
                        })
                    )}
                    <div ref={messagesEndRef} />
                </div>

                {/* Media Attachment Previews before sending */}
                {mediaList.length > 0 && (
                    <div className="px-4 py-2 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 flex items-center gap-2 overflow-x-auto shrink-0">
                        {mediaList.map((m, idx) => (
                            <div key={idx} className="relative group shrink-0">
                                {m.fileType === 'image' ? (
                                    <img src={m.url} alt="Attachment" className="w-12 h-12 object-cover rounded-lg border border-gray-200 dark:border-gray-700" />
                                ) : m.fileType === 'video' ? (
                                    <div className="w-16 h-12 rounded-lg bg-black flex items-center justify-center border border-gray-200 dark:border-gray-700 relative overflow-hidden">
                                        <video src={m.url} className="w-full h-full object-cover opacity-60" />
                                        <Video size={16} className="text-white absolute" />
                                    </div>
                                ) : (
                                    <div className="w-12 h-12 rounded-lg bg-gray-100 dark:bg-gray-800 flex flex-col items-center justify-center p-1 border border-gray-200 dark:border-gray-700">
                                        <FileText size={16} className="text-blue-600" />
                                        <span className="text-[9px] truncate max-w-[40px]">{m.fileName}</span>
                                    </div>
                                )}
                                <button
                                    type="button"
                                    onClick={() => setMediaList((prev) => prev.filter((_, i) => i !== idx))}
                                    className="absolute -top-1.5 -right-1.5 bg-red-500 text-white rounded-full p-0.5 shadow hover:scale-110 transition-transform"
                                >
                                    <X size={10} />
                                </button>
                            </div>
                        ))}
                    </div>
                )}

                {/* Composer Footer Form */}
                <form
                    onSubmit={handleSendMessage}
                    className="p-3 bg-white dark:bg-gray-900 border-t border-gray-200 dark:border-gray-800 flex items-center gap-1.5 shrink-0"
                >
                    <input
                        type="file"
                        ref={imageInputRef}
                        onChange={(e) => handleFileUpload(e, 'image')}
                        className="hidden"
                        multiple
                        accept="image/*"
                    />
                    <input
                        type="file"
                        ref={videoInputRef}
                        onChange={(e) => handleFileUpload(e, 'video')}
                        className="hidden"
                        multiple
                        accept="video/*"
                    />
                    <input
                        type="file"
                        ref={fileInputRef}
                        onChange={(e) => handleFileUpload(e, 'document')}
                        className="hidden"
                        multiple
                        accept="image/*,video/*,audio/*,.pdf,.doc,.docx,.xls,.xlsx,.zip"
                    />

                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => imageInputRef.current?.click()}
                        className="p-2 text-purple-600 hover:bg-purple-50 dark:text-purple-400 dark:hover:bg-purple-950/30 rounded-xl transition-colors"
                        title="Send Photo"
                    >
                        <ImageIcon size={18} />
                    </Button>

                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => videoInputRef.current?.click()}
                        className="p-2 text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-blue-950/30 rounded-xl transition-colors"
                        title="Send Video"
                    >
                        <Video size={18} />
                    </Button>

                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => fileInputRef.current?.click()}
                        className="p-2 text-gray-500 hover:text-gray-700 dark:text-gray-400 dark:hover:text-gray-200 rounded-xl transition-colors"
                        title="Attach File"
                    >
                        <Paperclip size={18} />
                    </Button>

                    <input
                        type="text"
                        value={textInput}
                        onChange={(e) => setTextInput(e.target.value)}
                        placeholder={
                            chatMode === 'group'
                                ? 'Send photo, video or message to all project employees...'
                                : `Direct message ${selectedEmp?.name || 'employee'}...`
                        }
                        disabled={isSending}
                        className="flex-1 px-4 py-2 text-xs sm:text-sm bg-gray-100 dark:bg-gray-800 border-none rounded-xl text-gray-900 dark:text-gray-100 placeholder-gray-400 dark:placeholder-gray-500 focus:outline-none focus:ring-2 focus:ring-blue-600/30"
                    />

                    <Button
                        type="submit"
                        variant="primary"
                        size="sm"
                        disabled={isSending || (!textInput.trim() && mediaList.length === 0)}
                        className="px-4 py-2 rounded-xl shadow-md shadow-blue-500/20 font-bold gap-1 text-xs sm:text-sm"
                    >
                        {isSending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                        <span className="hidden sm:inline">Send</span>
                    </Button>
                </form>
            </div>

            {/* Image Preview Modal */}
            {previewImage && (
                <div
                    className="fixed inset-0 z-[100] bg-black/80 flex items-center justify-center p-4"
                    onClick={() => setPreviewImage(null)}
                >
                    <div className="relative max-w-4xl max-h-[90vh] overflow-hidden rounded-2xl">
                        <img src={previewImage} alt="Full Preview" className="max-w-full max-h-[85vh] object-contain rounded-2xl" />
                        <button
                            onClick={() => setPreviewImage(null)}
                            className="absolute top-3 right-3 bg-black/60 text-white rounded-full p-2 hover:bg-black transition-colors"
                        >
                            <X size={20} />
                        </button>
                    </div>
                </div>
            )}
        </Modal>
    );
}
