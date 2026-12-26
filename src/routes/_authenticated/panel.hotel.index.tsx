import { createFileRoute } from "@tanstack/react-router";
import { HotelOccupancy } from "@/components/hotel-occupancy";

export const Route = createFileRoute("/_authenticated/panel/hotel/")({
  component: function HotelOcupacionPage() {
    return <HotelOccupancy />;
  },
});
