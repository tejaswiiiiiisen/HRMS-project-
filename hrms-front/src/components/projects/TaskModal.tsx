'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Calendar, Flag, MessageSquare, Image as ImageIcon, Video, Paperclip, X, Download, FileText, Eye } from 'lucide-react';
import { cn } from '@/utils/cn';
import { useConfirm } from '@/providers/ConfirmProvider';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { toast } from 'sonner';
import TaskChatModal, { TaskChatEmployee } from '@/components/chat/TaskChatModal';

export interface TaskAttachment {
    url: string;
    fileType: 'image' | 'video' | 'document' | 'audio';
    fileName?: string;
    uploadedAt?: string;
}

export interface TaskFormData {
    title: string;
    description: string;
    priority: 'Low' | 'Medium' | 'High' | 'Critical';
    dueDate: string;
    assignee: string;
    attachments?: TaskAttachment[];
}

interface TaskModalProps {
    isOpen: boolean;
    onClose: () => void;
    onSubmit: (task: TaskFormData) => void;
    onDelete?: (taskId: string) => void;
    task: any | null; 
    projectId?: string;
    team?: any[];
    isReadOnly?: boolean;
}

const initialFormState: TaskFormData = {
    title: '',
    description: '',
    priority: 'Medium',
    dueDate: '',
    assignee: '',
    attachments: [],
};

export default function TaskModal({ isOpen, onClose, onSubmit, onDelete, task, projectId, team = [], isReadOnly = false }: TaskModalProps) {
    const { confirm } = useConfirm();
    const [formData, setFormData] = useState<TaskFormData>(initialFormState);
    const [isChatOpen, setIsChatOpen] = useState(false);
    const [chatEmployee, setChatEmployee] = useState<TaskChatEmployee | null>(null);
    const [previewImage, setPreviewImage] = useState<string | null>(null);

    const imageInputRef = useRef<HTMLInputElement>(null);
    const videoInputRef = useRef<HTMLInputElement>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        if (task) {
            setFormData({
                title: task.title || '',
                description: task.description || '',
                priority: task.priority || 'Medium',
                dueDate: task.dueDate || '',
                assignee: task.assignee?._id || task.assignee || '',
                attachments: task.attachments || [],
            });
        } else if (isOpen) {
            setFormData(initialFormState);
        }
    }, [task, isOpen]);

    const handleChange = (
        e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>
    ) => {
        const { name, value } = e.target;
        setFormData((prev) => ({ ...prev, [name]: value }));
    };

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

                setFormData((prev) => ({
                    ...prev,
                    attachments: [
                        ...(prev.attachments || []),
                        {
                            url: resultUrl,
                            fileType: fType,
                            fileName: file.name,
                            uploadedAt: new Date().toISOString()
                        }
                    ]
                }));
                toast.success(`Attached ${file.name}`);
            };
            reader.readAsDataURL(file);
        });

        e.target.value = '';
    };

    const handleRemoveAttachment = (index: number) => {
        setFormData((prev) => ({
            ...prev,
            attachments: (prev.attachments || []).filter((_, i) => i !== index)
        }));
    };

    const handleClose = () => {
        setFormData(initialFormState);
        onClose();
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        onSubmit(formData);
        handleClose();
    };

    const handleDelete = async () => {
        if (task && onDelete) {
            const confirmed = await confirm("Are you sure you want to delete this task?", "Confirm Deletion");
            if (confirmed) {
                onDelete(task.id || task._id);
                handleClose();
            }
        }
    };

    const handleOpenAssigneeChat = () => {
        const assignedId = formData.assignee;
        if (!assignedId && team.length > 0) {
            const first = team[0];
            setChatEmployee({
                id: first._id || first.id,
                name: first.name,
                email: first.email,
                avatar: first.profile?.avatar || first.avatar,
                role: first.role
            });
        } else {
            const foundMember = team.find(m => (m._id || m.id) === assignedId);
            if (foundMember) {
                setChatEmployee({
                    id: foundMember._id || foundMember.id,
                    name: foundMember.name,
                    email: foundMember.email,
                    avatar: foundMember.profile?.avatar || foundMember.avatar,
                    role: foundMember.role
                });
            } else if (task?.assigneeName) {
                setChatEmployee({
                    id: typeof task.assignee === 'object' ? (task.assignee?._id || task.assignee?.id) : task.assignee || '',
                    name: task.assigneeName,
                    avatar: task.assigneeAvatar
                });
            }
        }
        setIsChatOpen(true);
    };

    const assignedMember = team.find(m => (m._id || m.id) === formData.assignee);
    const assigneeDisplayName = assignedMember?.name || task?.assigneeName || (formData.assignee ? 'Assignee' : null);

    return (
        <>
            <Modal
                isOpen={isOpen}
                onClose={handleClose}
                title={task ? (isReadOnly ? 'Task Details' : 'Edit Task') : 'Create New Task'}
                className="max-w-xl"
            >
                <form onSubmit={handleSubmit} className="space-y-5 p-2 max-h-[80vh] overflow-y-auto pr-1">
                    
                    {/* Title */}
                    <div className="space-y-1.5">
                        <label className="text-sm font-bold text-gray-700 dark:text-gray-300 transition-colors">Task Title</label>
                        <Input
                            name="title"
                            value={formData.title}
                            onChange={handleChange}
                            placeholder="e.g. Design Homepage & Upload Video Instructions"
                            required
                            className="text-gray-900 dark:text-gray-100"
                            disabled={isReadOnly}
                        />
                    </div>

                    {/* Description */}
                    <div className="space-y-1.5">
                        <label className="text-sm font-bold text-gray-700 dark:text-gray-300 transition-colors">Description</label>
                        <textarea
                            name="description"
                            value={formData.description}
                            onChange={handleChange}
                            className="w-full px-4 py-3 rounded-lg border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:focus:ring-blue-500/40 focus:border-blue-600 dark:focus:border-blue-500 h-24 resize-none text-gray-700 dark:text-gray-300 placeholder-gray-400 dark:placeholder-gray-600 transition-all text-sm shadow-sm dark:shadow-none"
                            placeholder="Add detailed instructions..."
                            disabled={isReadOnly}
                        />
                    </div>

                    {/* Media Attachments Section (Photos & Videos) */}
                    <div className="space-y-2.5 p-3.5 bg-gray-50/80 dark:bg-gray-900/50 rounded-xl border border-gray-200 dark:border-gray-800">
                        <div className="flex items-center justify-between">
                            <label className="text-xs font-bold uppercase tracking-wider text-gray-700 dark:text-gray-300 flex items-center gap-1.5">
                                📸 Task Media & Attachments
                                {formData.attachments && formData.attachments.length > 0 && (
                                    <span className="px-2 py-0.5 text-[10px] bg-blue-100 dark:bg-blue-900/60 text-blue-700 dark:text-blue-300 rounded-full font-extrabold">
                                        {formData.attachments.length}
                                    </span>
                                )}
                            </label>
                            
                            {!isReadOnly && (
                                <div className="flex items-center gap-1">
                                    <input
                                        type="file"
                                        ref={imageInputRef}
                                        onChange={(e) => handleFileUpload(e, 'image')}
                                        className="hidden"
                                        accept="image/*"
                                        multiple
                                    />
                                    <input
                                        type="file"
                                        ref={videoInputRef}
                                        onChange={(e) => handleFileUpload(e, 'video')}
                                        className="hidden"
                                        accept="video/*"
                                        multiple
                                    />
                                    <input
                                        type="file"
                                        ref={fileInputRef}
                                        onChange={(e) => handleFileUpload(e, 'document')}
                                        className="hidden"
                                        accept=".pdf,.doc,.docx,.xls,.xlsx,.zip,audio/*"
                                        multiple
                                    />

                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => imageInputRef.current?.click()}
                                        className="h-7 px-2 text-[11px] gap-1 text-purple-600 dark:text-purple-400 border-purple-200 dark:border-purple-900/50 hover:bg-purple-50 dark:hover:bg-purple-950/30"
                                        title="Attach Photos"
                                    >
                                        <ImageIcon size={13} /> Photo
                                    </Button>

                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => videoInputRef.current?.click()}
                                        className="h-7 px-2 text-[11px] gap-1 text-blue-600 dark:text-blue-400 border-blue-200 dark:border-blue-900/50 hover:bg-blue-50 dark:hover:bg-blue-950/30"
                                        title="Attach Video"
                                    >
                                        <Video size={13} /> Video
                                    </Button>

                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={() => fileInputRef.current?.click()}
                                        className="h-7 px-2 text-[11px] gap-1 text-gray-600 dark:text-gray-400 border-gray-200 dark:border-gray-700 hover:bg-gray-100 dark:hover:bg-gray-800"
                                        title="Attach File"
                                    >
                                        <Paperclip size={13} /> File
                                    </Button>
                                </div>
                            )}
                        </div>

                        {/* Media Grid Display */}
                        {formData.attachments && formData.attachments.length > 0 ? (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
                                {formData.attachments.map((att, idx) => (
                                    <div key={idx} className="relative group rounded-xl overflow-hidden border border-gray-200 dark:border-gray-800 bg-white dark:bg-gray-950 p-2 flex flex-col justify-between shadow-xs">
                                        {att.fileType === 'image' ? (
                                            <div className="relative cursor-pointer" onClick={() => setPreviewImage(att.url)}>
                                                <img src={att.url} alt={att.fileName || 'Photo attachment'} className="w-full h-32 object-cover rounded-lg" />
                                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center text-white text-xs font-semibold gap-1">
                                                    <Eye size={16} /> Click to View
                                                </div>
                                            </div>
                                        ) : att.fileType === 'video' ? (
                                            <div className="space-y-1">
                                                <video controls src={att.url} className="w-full h-32 object-cover rounded-lg bg-black" />
                                                <div className="flex items-center gap-1 text-[10px] font-bold text-blue-600 dark:text-blue-400">
                                                    <Video size={12} /> Video Attachment
                                                </div>
                                            </div>
                                        ) : att.fileType === 'audio' ? (
                                            <div className="p-2 space-y-1">
                                                <audio controls src={att.url} className="w-full h-8" />
                                                <span className="text-[10px] text-gray-500 truncate block">{att.fileName}</span>
                                            </div>
                                        ) : (
                                            <a
                                                href={att.url}
                                                download={att.fileName || 'attachment'}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className="flex items-center gap-2 p-3 bg-gray-50 dark:bg-gray-900 rounded-lg hover:bg-blue-50 dark:hover:bg-blue-950/40 text-xs text-blue-600 dark:text-blue-400 font-semibold"
                                            >
                                                <FileText size={18} />
                                                <span className="truncate flex-1">{att.fileName || 'Document'}</span>
                                                <Download size={14} />
                                            </a>
                                        )}

                                        <div className="flex items-center justify-between mt-1 text-[10px] text-gray-400 px-1">
                                            <span className="truncate max-w-[150px]">{att.fileName || 'Attachment'}</span>
                                            {!isReadOnly && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveAttachment(idx)}
                                                    className="text-red-500 hover:text-red-700 dark:hover:text-red-400 p-0.5"
                                                    title="Remove media"
                                                >
                                                    <X size={13} />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                ))}
                            </div>
                        ) : (
                            <p className="text-xs text-gray-400 dark:text-gray-500 text-center py-3 italic">
                                No media attached yet. HR & Employees can upload photos or videos for instruction or progress proof.
                            </p>
                        )}
                    </div>

                    {/* Priority & Date Grid */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div className="space-y-1.5">
                            <label className="text-sm font-bold text-gray-700 dark:text-gray-300 transition-colors">Priority</label>
                            <div className="relative">
                                <Flag size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 transition-colors" />
                                <select
                                    name="priority"
                                    value={formData.priority}
                                    onChange={handleChange}
                                    className="w-full h-10 pl-10 pr-4 rounded-md border border-gray-300 dark:border-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-600 dark:focus:ring-blue-500/40 focus:border-transparent text-sm bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 font-medium cursor-pointer appearance-none transition-all shadow-sm dark:shadow-none"
                                    disabled={isReadOnly}
                                >
                                    <option value="Low">Low</option>
                                    <option value="Medium">Medium</option>
                                    <option value="High">High</option>
                                    <option value="Critical">Critical</option>
                                </select>
                            </div>
                        </div>
                        
                        <div className="space-y-1.5">
                            <label className="text-sm font-bold text-gray-700 dark:text-gray-300 transition-colors">Due Date</label>
                            <div className="relative">
                                <Calendar size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500 pointer-events-none transition-colors" />
                                <Input
                                    type="date"
                                    name="dueDate"
                                    value={formData.dueDate}
                                    onChange={handleChange}
                                    className="pl-10 text-gray-900 dark:text-gray-100 [color-scheme:light] dark:[color-scheme:dark]"
                                    required
                                    disabled={isReadOnly}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Assignee Grid with Chat Button */}
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between">
                            <label className="text-sm font-bold text-gray-700 dark:text-gray-300 transition-colors">
                                Assign Task To (Team Member)
                            </label>
                            {assigneeDisplayName && (
                                <button
                                    type="button"
                                    onClick={handleOpenAssigneeChat}
                                    className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline flex items-center gap-1"
                                >
                                    <MessageSquare size={13} />
                                    Chat with {assigneeDisplayName}
                                </button>
                            )}
                        </div>
                        <select
                            name="assignee"
                            value={formData.assignee}
                            onChange={handleChange}
                            className="w-full h-10 px-3 rounded-md border border-gray-300 dark:border-gray-800 focus:outline-none focus:ring-2 focus:ring-blue-600 dark:focus:ring-blue-500/40 focus:border-transparent text-sm bg-white dark:bg-gray-950 text-gray-900 dark:text-gray-100 font-medium cursor-pointer transition-all shadow-sm dark:shadow-none"
                            disabled={isReadOnly}
                        >
                            <option value="">Unassigned</option>
                            {team.map((member: any) => (
                                <option key={member._id || member.id} value={member._id || member.id}>
                                    {member.name} ({member.email})
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Chat with Employee & Broadcast Media Button */}
                    <div className="pt-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={handleOpenAssigneeChat}
                            className="w-full gap-2 border-blue-200 dark:border-blue-900/50 text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-blue-950/30 font-semibold text-xs py-2.5 shadow-sm"
                        >
                            <MessageSquare size={15} />
                            {assigneeDisplayName ? `Send Photos/Videos & Chat with ${assigneeDisplayName}` : 'Broadcast Photo/Video to All Employees in Group Chat'}
                        </Button>
                    </div>

                    {/* Footer Actions */}
                    <div className="pt-6 mt-6 border-t border-gray-100 dark:border-gray-800 flex flex-col sm:flex-row gap-3 transition-colors">
                        {isReadOnly ? (
                            <Button
                                variant="primary"
                                type="button"
                                onClick={handleClose}
                                className="w-full font-semibold"
                            >
                                Close
                            </Button>
                        ) : (
                            <>
                                {task && (
                                    <Button 
                                        variant="outline" 
                                        type="button" 
                                        onClick={handleDelete}
                                        className="border-red-200 dark:border-red-900/50 text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/20 transition-all font-semibold"
                                    >
                                        Delete Task
                                    </Button>
                                )}
                                <div className="flex-1 flex gap-3">
                                    <Button
                                        variant="ghost"
                                        type="button"
                                        onClick={handleClose}
                                        className="flex-1 text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
                                    >
                                        Cancel
                                    </Button>
                                    <Button
                                        variant="primary"
                                        type="submit"
                                        className="flex-1 shadow-md shadow-blue-500/25 dark:shadow-none font-semibold"
                                    >
                                        {task ? 'Save Changes' : 'Create Task'}
                                    </Button>
                                </div>
                            </>
                        )}
                    </div>
                </form>
            </Modal>

            {/* Photo Lightbox Preview Modal */}
            {previewImage && (
                <div
                    className="fixed inset-0 z-[110] bg-black/80 flex items-center justify-center p-4"
                    onClick={() => setPreviewImage(null)}
                >
                    <div className="relative max-w-4xl max-h-[90vh] overflow-hidden rounded-2xl">
                        <img src={previewImage} alt="Full Attachment Preview" className="max-w-full max-h-[85vh] object-contain rounded-2xl" />
                        <button
                            onClick={() => setPreviewImage(null)}
                            className="absolute top-3 right-3 bg-black/60 text-white rounded-full p-2 hover:bg-black transition-colors"
                        >
                            <X size={20} />
                        </button>
                    </div>
                </div>
            )}

            {/* Task Direct & Group Chat Modal */}
            <TaskChatModal
                isOpen={isChatOpen}
                onClose={() => setIsChatOpen(false)}
                employee={chatEmployee}
                projectId={projectId || task?.project}
                task={task ? {
                    id: task.id || task._id,
                    title: formData.title || task.title,
                    status: task.status,
                    priority: formData.priority || task.priority,
                    dueDate: formData.dueDate || task.dueDate
                } : (formData.title ? { title: formData.title, priority: formData.priority, dueDate: formData.dueDate } : null)}
                teamMembers={team.map(m => ({
                    id: m._id || m.id,
                    name: m.name,
                    email: m.email,
                    avatar: m.profile?.avatar || m.avatar,
                    role: m.role
                }))}
            />
        </>
    );
}
