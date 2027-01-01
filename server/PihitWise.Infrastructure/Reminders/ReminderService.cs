using Microsoft.EntityFrameworkCore;
using PihitWise.Application.Reminders;
using PihitWise.Infrastructure.Persistence;
using PihitWise.Domain.Entities;


namespace PihitWise.Infrastructure.Reminders
{
    public class ReminderService : IReminderService
    {
        // "Due soon" starts this close to the due km or date.
        private const int SoonKm = 500;
        private const int SoonDays = 30;

        private readonly AppDbContext _db;

        public ReminderService(AppDbContext db)
        {
            _db = db;
        }
        public async Task<List<ReminderResponse>?> GetByVehicleAsync(Guid userId, Guid vehicleId)
        {
            var owns = await _db.Vehicles
                .AnyAsync(v => v.Id == vehicleId && v.UserId == userId);
            if (!owns) return null;
            var reminders = await _db.Reminders
                .Include(r => r.Vehicle)
                .Where(r => r.Vehicle.UserId == userId && r.VehicleId == vehicleId)
                .OrderByDescending(r => r.DueDate)
                .ToListAsync();
            // Most urgent first. Done ones stay newest due date first.
            return reminders.Select(ToResponse)
                .OrderBy(r => Rank(r.Status))
                .ThenBy(r => r.IsDone ? 0 : Urgency(r))
                .ToList();
        }
        public async Task<ReminderResponse?> CreateAsync(Guid userId, Guid vehicleId, ReminderRequest request)
        {
            var vehicle = await _db.Vehicles
                .FirstOrDefaultAsync(v => v.Id == vehicleId && v.UserId == userId);
            if (vehicle is null) return null;
            var reminder = new Reminder
            {
                Vehicle = vehicle,
                Id = Guid.NewGuid(),
                VehicleId = vehicleId,
                Title = request.Title,
                // A repeating reminder with no due km starts from the bike's odometer now.
                DueOdometer = request.DueOdometer
                    ?? (request.RepeatEveryKm is int every ? vehicle.Odometer + every : null),
                DueDate = request.DueDate,
                RepeatEveryKm = request.RepeatEveryKm,
                IsDone = false,
                CreatedAt = DateTime.UtcNow
            };
            _db.Reminders.Add(reminder);
            await _db.SaveChangesAsync();
            return ToResponse(reminder);
        }

        public async Task<ReminderResponse?> UpdateAsync(Guid userId, Guid id, ReminderRequest request)
        {
            var reminder = await _db.Reminders
                .Include(r => r.Vehicle)
                .FirstOrDefaultAsync(r => r.Id == id && r.Vehicle.UserId == userId);
            if (reminder is null) return null;
            reminder.Title = request.Title;
            reminder.DueOdometer = request.DueOdometer
                ?? (request.RepeatEveryKm is int every ? reminder.Vehicle.Odometer + every : null);
            reminder.DueDate = request.DueDate;
            reminder.RepeatEveryKm = request.RepeatEveryKm;
            await _db.SaveChangesAsync();
            return ToResponse(reminder);
        }

        public async Task<ReminderResponse?> MarkDoneAsync(Guid userId, Guid id)
        {
            var reminder = await _db.Reminders
                .Include(r => r.Vehicle)
                .FirstOrDefaultAsync(r => r.Id == id && r.Vehicle.UserId == userId);
            if (reminder is null) return null;
            if (reminder.RepeatEveryKm is int every)
            {
                // Repeating: the next one is due "every" km from where the bike is now.
                reminder.DueOdometer = reminder.Vehicle.Odometer + every;
                reminder.IsDone = false;
            }
            else
            {
                reminder.IsDone = true;
            }
            await _db.SaveChangesAsync();
            return ToResponse(reminder);
        }

        public async Task<bool> DeleteAsync(Guid userId, Guid id)
        {
            var reminder = await _db.Reminders
                .Include(r => r.Vehicle)
                .FirstOrDefaultAsync(r => r.Id == id && r.Vehicle.UserId == userId);
            if (reminder is null) return false;
            _db.Reminders.Remove(reminder);
            await _db.SaveChangesAsync();
            return true;
        }

        private static ReminderResponse ToResponse(Reminder r)
        {
            var today = DateOnly.FromDateTime(DateTime.UtcNow);

            int? kmLeft = r.DueOdometer is null ? null : r.DueOdometer - r.Vehicle.Odometer;
            int? daysLeft = r.DueDate is null ? null : r.DueDate.Value.DayNumber - today.DayNumber;

            string status;
            if (r.IsDone) status = "done";
            else if (kmLeft < 0 || daysLeft < 0) status = "overdue";
            else if (kmLeft <= SoonKm || daysLeft <= SoonDays) status = "soon";
            else status = "ok";

            return new ReminderResponse(
                r.Id,
                r.VehicleId,
                r.Title,
                r.DueOdometer,
                r.DueDate,
                r.IsDone,
                status,
                kmLeft,
                daysLeft,
                r.CreatedAt,
                r.RepeatEveryKm
                );
        }

        private static int Rank(string status) => status switch
        {
            "overdue" => 0,
            "soon" => 1,
            "ok" => 2,
            _ => 3
        };

        // Lower = more urgent. Km and days are each measured against their "soon" limit so they can be
        // compared (50 km left is as urgent as 3 days left). With both set, the closer one counts.
        private static double Urgency(ReminderResponse r) => Math.Min(
            r.KmLeft / (double)SoonKm ?? double.MaxValue,
            r.DaysLeft / (double)SoonDays ?? double.MaxValue);
    }
}
