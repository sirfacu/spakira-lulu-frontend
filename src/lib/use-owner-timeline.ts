import { useMemo } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { appointmentsQuery } from "@/lib/spa-queries";
import {
  buildOwnerTimeline,
  todayIso,
  type OwnerHotelReservation,
  type OwnerModule,
  type OwnerVetAppointment,
  type OwnerVetHospitalization,
} from "@/lib/owner-timeline";

/** Citas, reservas e internaciones del dueño. La usan «Mis servicios» y el inicio. */
export function useOwnerTimelineItems(modules: OwnerModule[], enabled = true) {
  const hotelOn = modules.includes("hotel");
  const vetOn = modules.includes("vet");
  const today = todayIso();
  const hotel = useQuery({
    queryKey: ["me", "hotel-reservations"],
    queryFn: () => api<{ items: OwnerHotelReservation[] }>("/me/hotel/reservations"),
    enabled: hotelOn && enabled,
  });
  const appts = useQuery({ ...appointmentsQuery, enabled });
  const vetAppts = useQuery({
    queryKey: ["me", "veterinary-appointments"],
    queryFn: () => api<{ items: OwnerVetAppointment[] }>("/me/veterinary/appointments"),
    enabled: vetOn && enabled,
  });
  const vetHosp = useQuery({
    queryKey: ["me", "veterinary-hospitalizations"],
    queryFn: () => api<{ items: OwnerVetHospitalization[] }>("/me/veterinary/hospitalizations"),
    enabled: vetOn && enabled,
  });
  const items = useMemo(
    () =>
      buildOwnerTimeline({
        modules,
        hotel: hotel.data?.items ?? [],
        appointments: appts.data ?? [],
        vetAppointments: vetAppts.data?.items ?? [],
        vetHospitalizations: vetHosp.data?.items ?? [],
        today,
      }),
    [modules, hotel.data, appts.data, vetAppts.data, vetHosp.data, today],
  );
  return { items, hotel, appts, vetAppts, vetHosp };
}
