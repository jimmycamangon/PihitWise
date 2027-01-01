using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace PihitWise.Infrastructure.Migrations
{
    /// <inheritdoc />
    public partial class AddFuelLogDetailsUnknown : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<bool>(
                name: "DetailsUnknown",
                table: "FuelLogs",
                type: "boolean",
                nullable: false,
                defaultValue: false);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "DetailsUnknown",
                table: "FuelLogs");
        }
    }
}
