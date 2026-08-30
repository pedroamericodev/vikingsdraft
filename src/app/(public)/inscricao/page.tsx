import { formatDate } from "@/domain/format";
import { getPublicEvent } from "@/server/services/public-registration";
import { RegistrationForm } from "@/components/public/registration-form";

export const metadata = { title: "Inscrição na peneira" };

export default async function InscricaoPage(props: PageProps<"/inscricao">) {
  const { evento } = await props.searchParams;
  const slug = typeof evento === "string" ? evento : "";
  const event = await getPublicEvent(slug);

  if (!event || !event.open) {
    return (
      <div className="vl-rise border border-line-strong bg-bg-alt/80 p-6 sm:p-8">
        <h1 className="font-display text-[clamp(34px,8vw,56px)] leading-[0.9] font-extrabold uppercase">
          Inscrições <span className="text-brand">encerradas</span>
        </h1>
        <p className="mt-4 text-sm leading-relaxed text-text-dim">
          {event
            ? `As inscrições para ${event.name} não estão abertas no momento.`
            : "Este link de inscrição não está ativo."}{" "}
          Acompanhe o Discord e o WhatsApp da Vikings League para saber da próxima peneira.
        </p>
      </div>
    );
  }

  const period =
    event.startDate || event.endDate ? `${formatDate(event.startDate)} → ${formatDate(event.endDate)}` : null;

  return (
    <div className="vl-rise">
      <h1 className="font-display text-[clamp(38px,9vw,64px)] leading-[0.88] font-extrabold text-balance uppercase">
        Inscreva-se na <span className="text-brand">peneira</span>
      </h1>
      <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <span className="font-display text-xl font-bold uppercase">{event.name}</span>
        {period ? <span className="text-xs tracking-[0.12em] text-text-dim uppercase">{period}</span> : null}
      </div>
      {event.description ? <p className="mt-3 text-sm leading-relaxed text-text-body">{event.description}</p> : null}
      <p className="mt-3 text-sm leading-relaxed text-text-dim">
        Preencha com atenção: nick, Discord e posições são o que a comissão usa para montar os times de teste.
      </p>

      <RegistrationForm slug={event.slug} eventName={event.name} />
    </div>
  );
}
