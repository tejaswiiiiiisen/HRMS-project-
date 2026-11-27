import apiClient from './apiClient';

export interface ChatUser {
    id: string;
    _id: string;
    name: string;
    email: string;
    role: string;
    avatar?: string | null;
}

export interface ChatMedia {
    url: string;
    fileType: 'image' | 'video' | 'document' | 'audio';
    fileName?: string;
}

export interface DirectMessageRecord {
    _id: string;
    id?: string;
    sender: any; // User object or ID
    receiver: any; // User object or ID
    text: string;
    media?: ChatMedia[];
    read: boolean;
    createdAt: string;
}

export interface ConversationRecord {
    user: ChatUser;
    latestMessage: {
        id: string;
        text: string;
        media?: ChatMedia[];
        sender: string;
        createdAt: string;
        read: boolean;
    } | null;
    unreadCount: number;
    lastActivity: string;
}

export const directChatService = {
    getConversations: async (): Promise<ConversationRecord[]> => {
        const response = await apiClient.get('/direct-chat/conversations');
        return response.data.conversations || [];
    },

    getMessages: async (otherUserId: string): Promise<DirectMessageRecord[]> => {
        const response = await apiClient.get(`/direct-chat/messages/${otherUserId}`);
        return response.data.messages || [];
    },

    sendMessage: async (payload: {
        receiverId: string;
        text?: string;
        media?: ChatMedia[];
    }): Promise<DirectMessageRecord> => {
        const response = await apiClient.post('/direct-chat/messages', payload);
        return response.data.data;
    },

    markAsRead: async (otherUserId: string): Promise<void> => {
        await apiClient.put(`/direct-chat/read/${otherUserId}`);
    }
};

export default directChatService;
