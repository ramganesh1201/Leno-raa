import { useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { academyService } from "@/services/academy.service";
import { useAuth } from "./useAuth";

export const academyKeys = {
  all: ["academy"] as const,
  courses: ["academy", "courses"] as const,
  course: (slug: string) => ["academy", "course", slug] as const,
  myLearning: (userId?: string) => ["academy", "my-learning", userId] as const,
  learningCourse: (userId: string | undefined, courseId: string) =>
    ["academy", "learn", userId, courseId] as const,
  order: (orderId: string) => ["academy", "order", orderId] as const,
  adminOverview: ["admin", "academy", "overview"] as const,
  adminNotifications: ["admin", "academy", "notifications"] as const,
  adminContent: (courseId: string) => ["admin", "academy", "content", courseId] as const,
};

function playSoftNotificationTone() {
  try {
    if (typeof window === "undefined") return;
    const Ctx = (window as any).AudioContext || (window as any).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = "sine";
    osc.frequency.setValueAtTime(660, ctx.currentTime);
    gain.gain.setValueAtTime(0.06, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.35);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.36);
  } catch {
    // Browser autoplay policies may block sound before user gesture — safe no-op.
  }
}

export function useAcademyCourses() {
  return useQuery({
    queryKey: academyKeys.courses,
    queryFn: () => academyService.getPublishedCourses(),
    staleTime: 5 * 60 * 1000,
  });
}

export function useAcademyCourse(slug: string) {
  return useQuery({
    queryKey: academyKeys.course(slug),
    queryFn: () => academyService.getCourseBySlug(slug),
    enabled: Boolean(slug),
  });
}

export function useMyLearning() {
  const { user } = useAuth();
  const queryClient = useQueryClient();

  useEffect(() => {
    if (!user?.id) return;
    const channel = supabase
      .channel(`student_academy_${user.id}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "course_orders", filter: `user_id=eq.${user.id}` },
        () => queryClient.invalidateQueries({ queryKey: academyKeys.myLearning(user.id) }),
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "course_entitlements",
          filter: `user_id=eq.${user.id}`,
        },
        () => queryClient.invalidateQueries({ queryKey: academyKeys.myLearning(user.id) }),
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user?.id, queryClient]);

  return useQuery({
    queryKey: academyKeys.myLearning(user?.id),
    queryFn: () => academyService.getMyLearningDashboard(),
    enabled: Boolean(user?.id),
  });
}

export function useCourseLearning(courseId: string) {
  const { user } = useAuth();
  return useQuery({
    queryKey: academyKeys.learningCourse(user?.id, courseId),
    queryFn: () => academyService.getCourseLearningPayload(courseId),
    enabled: Boolean(user?.id && courseId),
  });
}

export function useAdminAcademyOverview() {
  return useQuery({
    queryKey: academyKeys.adminOverview,
    queryFn: () => academyService.getAdminAcademyOverview(),
    refetchInterval: 30_000, // Recovery polling fallback if realtime drops
  });
}

export function useAdminAcademyNotifications() {
  const queryClient = useQueryClient();
  const prevUnreadRef = useRef<number | null>(null);

  const query = useQuery({
    queryKey: academyKeys.adminNotifications,
    queryFn: () => academyService.getAdminNotifications(),
    refetchInterval: 30_000, // Recovery polling fallback
  });

  const notifications = query.data || [];
  const unreadCount = notifications.filter((n) => !n.is_read).length;

  useEffect(() => {
    if (prevUnreadRef.current !== null && unreadCount > prevUnreadRef.current) {
      playSoftNotificationTone();
    }
    prevUnreadRef.current = unreadCount;
  }, [unreadCount]);

  useEffect(() => {
    const channel = supabase
      .channel("admin_academy_notifications")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "admin_notifications" },
        () => {
          queryClient.invalidateQueries({ queryKey: academyKeys.adminNotifications });
          queryClient.invalidateQueries({ queryKey: academyKeys.adminOverview });
        },
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [queryClient]);

  const markRead = useMutation({
    mutationFn: (id?: string) => academyService.markAdminNotificationRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: academyKeys.adminNotifications });
    },
  });

  return {
    ...query,
    notifications,
    unreadCount,
    markRead,
  };
}
