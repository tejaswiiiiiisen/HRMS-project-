import apiClient from './apiClient';
import { ChatMedia, DirectMessageRecord } from './directChatService';

export const projectChatService = {
    getProjectMessages: async (projectId: string, taskId?: string): Promise<DirectMessageRecord[]> => {
        const response = await apiClient.get(`/project-chat/${projectId}`, {
            params: { taskId }
        });
        return response.data.messages || [];
    },

    sendProjectMessage: async (payload: {
        projectId: string;
        taskId?: string;
        text?: string;
        media?: ChatMedia[];
    }): Promise<DirectMessageRecord> => {
        const response = await apiClient.post('/project-chat/messages', payload);
        return response.data.data;
    }
};

export default projectChatService;
