'use client';

import React from 'react';
import DirectChatView from '@/components/chat/DirectChatView';

export default function MessagesPage() {
    return (
        <div className="p-4 sm:p-6 space-y-6">
            <DirectChatView />
        </div>
    );
}
