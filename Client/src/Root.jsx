import React from 'react';
import { Outlet } from 'react-router';
import Header from './Header/Header';
import Footer from './Footer/Footer';
import { CommandProvider } from './context/CommandContext';
import CommandMenu from './components/command/CommandMenu';
import ShortcutsDialog from './components/command/ShortcutsDialog';
import AnnouncementBanner from './components/common/AnnouncementBanner';
import FeedbackButton from './components/feedback/FeedbackButton';

const Root = () => {
    return (
        <CommandProvider>
            <div className="flex min-h-screen flex-col bg-bg text-fg">
                <AnnouncementBanner />
                <Header />
                <main className="flex-1">
                    <Outlet />
                </main>
                <Footer />
            </div>
            <CommandMenu />
            <ShortcutsDialog />
            <FeedbackButton />
        </CommandProvider>
    );
};

export default Root;
