
namespace PihitWise.Domain.Entities
{
    public class FuelLog
    {
        public Guid VehicleId { get; set; }
        public Vehicle Vehicle { get; set; } = null!;
        public DateOnly Date { get; set; }
        public decimal Cost { get; set; }
        public Guid Id { get; set; }
        public int Odometer { get; set; }
        public decimal Liters { get; set; }
        public bool IsFullTank { get; set; }
        // The rider filled up but doesn't remember the liters and cost. Both are 0 then, and mean "unknown".
        public bool DetailsUnknown { get; set; }
        public DateTime CreatedAt { get; set; }
    }
}
