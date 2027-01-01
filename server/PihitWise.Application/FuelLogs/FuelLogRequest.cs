using System.ComponentModel.DataAnnotations;

namespace PihitWise.Application.FuelLogs
{
    public record FuelLogRequest
    (
        DateOnly Date,
        [Range(0, 1000000)] int Odometer,
        [Range(0, 1000)] decimal Liters,
        [Range(0, 1000000)] decimal Cost,
        bool IsFullTank,
        // Only the date and odometer are known. Liters, cost and full tank are ignored.
        bool DetailsUnknown = false
    ) : IValidatableObject
    {
        public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
        {
            if (!DetailsUnknown && Liters < 0.01m)
                yield return new ValidationResult("Liters must be between 0.01 and 1000.", [nameof(Liters)]);
        }
    }
}
