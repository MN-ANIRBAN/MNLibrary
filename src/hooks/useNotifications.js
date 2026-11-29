import { useState, useEffect, useCallback } from 'react';
import { supabase } from '../supabase/config';
import { createRealtimeChannel } from '../utils/realtimeChannel';

export function useNotifications(user) {
  const [notifications, setNotifications] = useState([]);

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    const { data, error } = await supabase
      .from('system_notifications')
      .select('*')
      .eq('user_id', user.id)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching notifications:', error);
    } else {
      setNotifications(data || []);
    }
  }, [user]);

  useEffect(() => {
    if (!user) return;

    fetchNotifications();

    // ── Resilient Realtime channel ────────────────────────────────────────
    return createRealtimeChannel({
      channelName: `public:system_notifications:user_${user.id}`,
      table: 'system_notifications',
      filter: `user_id=eq.${user.id}`,
      onPayload: () => fetchNotifications(),
      onReconnect: () => fetchNotifications(),
    });
  }, [user, fetchNotifications]);

  const markAsRead = async (id) => {
    if (!user) return;

    // Optimistic update
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, is_read: true } : n));

    const { error } = await supabase
      .from('system_notifications')
      .update({ is_read: true })
      .eq('id', id);

    if (error) {
      console.error('Error marking notification as read:', error);
      fetchNotifications(); // revert on error
    }
  };

  const markAllAsRead = async () => {
    if (!user) return;

    setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));

    const { error } = await supabase
      .from('system_notifications')
      .update({ is_read: true })
      .eq('user_id', user.id)
      .eq('is_read', false);

    if (error) {
      console.error('Error marking all notifications as read:', error);
      fetchNotifications();
    }
  };

  return {
    notifications,
    unreadCount: notifications.filter(n => !n.is_read).length,
    markAsRead,
    markAllAsRead,
  };
}
