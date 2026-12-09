const localDate = new Intl.DateTimeFormat('en-US', {
  year: 'numeric', month: 'short', day: 'numeric',
});
const localTime = new Intl.DateTimeFormat('en-US', {
  hour: 'numeric', minute: '2-digit', hour12: true,
});

for (const time of document.querySelectorAll('.history time[datetime]')) {
  const savedAt = new Date(time.dateTime);
  if (Number.isNaN(savedAt.getTime())) continue;

  const clock = time.querySelector('span');
  clock.textContent = localTime.format(savedAt);
  time.replaceChildren(localDate.format(savedAt), ' ', clock);
}
