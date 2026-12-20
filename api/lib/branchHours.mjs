export function getBranchLiveStatus(branch, now = new Date()) {
  if (!branch.isHoursVerified) {
    return { isOpen: false, label: "Call to confirm hours" };
  }
  const istString = now.toLocaleString("en-US", { timeZone: "Asia/Kolkata" });
  const ist = new Date(istString);
  const day = ist.getDay();
  const currentMinutes = ist.getHours() * 60 + ist.getMinutes();

  const openHour =
    branch.id === "thagarapuvalasa" && day === 1 ? 9 : branch.openHour;
  const openMinutes = openHour * 60 + branch.openMinute;
  const closeMinutes = branch.closeHour * 60 + branch.closeMinute;

  const isOpen = currentMinutes >= openMinutes && currentMinutes < closeMinutes;
  return { isOpen, label: isOpen ? "Open Now" : "Closed Now" };
}
